/**
 * Zoho OAuth authorization-code flow for desktop apps, with PKCE and a loopback redirect.
 * https://www.zoho.com/developer/oauth/mobile-and-desktop-apps/overview.html
 */
import { execFile, spawn } from "child_process";
import crypto from "crypto";
import http from "http";
import https from "https";
import { performance } from "perf_hooks";
import querystring from "querystring";

const SCOPE = "ZohoAnalytics.fullaccess.all";
const TOKEN_REQUEST_TIMEOUT_MS = 30_000;
const DEADLINE_CHECK_MS = 1_000;
/** Time an open connection gets to receive its result page before it is cut. */
const DRAIN_MS = 1_000;
const DESKTOP_VARS = [
  "DISPLAY",
  "WAYLAND_DISPLAY",
  "XAUTHORITY",
  "DBUS_SESSION_BUS_ADDRESS",
  "XDG_CURRENT_DESKTOP",
  "XDG_RUNTIME_DIR",
];
const LOOPBACK_HOSTS = ["localhost", "127.0.0.1", "[::1]"];
const DATA_CENTER_HOSTS = [
  "accounts.zoho.com",
  "accounts.zoho.eu",
  "accounts.zoho.in",
  "accounts.zoho.com.au",
  "accounts.zoho.jp",
  "accounts.zohocloud.ca",
  "accounts.zoho.sa",
  "accounts.zoho.uk",
];

export interface OAuthSettings {
  clientId: string;
  clientSecret: string;
  accountsHost: string;
  redirectUri: string;
}

export interface OAuthTokens {
  refreshToken: string;
  accessToken: string;
}

export interface SignIn {
  authUrl: string;
  browserOpened: boolean;
  tokens: Promise<OAuthTokens>;
}

const escapeHtml = (text: string): string => text.replace(/[&<>]/g, (c) => `&#${c.charCodeAt(0)};`);

function reply(res: http.ServerResponse, status: number, message: string): void {
  res.writeHead(status, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    Connection: "close",
  });
  res.end(`<!DOCTYPE html><meta charset="utf-8"><title>Zoho Analytics MCP</title><p>${escapeHtml(message)}</p>`);
}

function exchangeCode(
  settings: OAuthSettings,
  code: string,
  codeVerifier: string,
  signal: AbortSignal,
): Promise<OAuthTokens> {
  const body = querystring.stringify({
    client_id: settings.clientId,
    client_secret: settings.clientSecret,
    grant_type: "authorization_code",
    code,
    redirect_uri: settings.redirectUri,
    code_verifier: codeVerifier,
  });

  return new Promise((resolve, reject) => {
    const req = https.request(
      `https://${settings.accountsHost}/oauth/v2/token`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "Content-Length": Buffer.byteLength(body),
        },
        timeout: TOKEN_REQUEST_TIMEOUT_MS,
        signal,
      },
      (res) => {
        let data = "";
        res.on("data", (chunk) => (data += chunk));
        const cutOff = () => reject(new Error("The connection to Zoho closed early."));
        res.on("error", cutOff);
        // Stops the promise hanging on a cut connection; a complete response has already settled it.
        res.on("close", () => !res.complete && cutOff());
        res.on("end", () => {
          let json: { access_token?: string; refresh_token?: string; error?: string };
          try {
            json = JSON.parse(data);
          } catch {
            return reject(new Error(`Zoho returned an unreadable token response (HTTP ${res.statusCode}).`));
          }
          if (json.error) return reject(new Error(`Zoho rejected the sign-in: ${json.error}`));
          if (!json.access_token || !json.refresh_token) {
            return reject(new Error("Zoho did not return a refresh token."));
          }
          resolve({ accessToken: json.access_token, refreshToken: json.refresh_token });
        });
      },
    );
    req.on("timeout", () => req.destroy(new Error("Timed out while requesting the token from Zoho.")));
    req.on("error", reject);
    req.end(body);
  });
}

/**
 * MCP hosts often start servers without the variables a Linux browser needs, so ask the user's
 * systemd session for them. Resolves null when there is no desktop to open a browser on.
 */
function linuxDesktopEnv(): Promise<NodeJS.ProcessEnv | null> {
  if (process.env.DISPLAY || process.env.WAYLAND_DISPLAY) return Promise.resolve(process.env);
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    XDG_RUNTIME_DIR: process.env.XDG_RUNTIME_DIR || `/run/user/${process.getuid?.()}`,
  };

  return new Promise((resolve) => {
    execFile("systemctl", ["--user", "show-environment"], { env, timeout: 1_000 }, (err, stdout) => {
      if (err) return resolve(null);
      for (const line of String(stdout).split("\n")) {
        const [name, ...value] = line.split("=");
        if (DESKTOP_VARS.includes(name) && !env[name]) env[name] = value.join("=");
      }
      resolve(env.DISPLAY || env.WAYLAND_DISPLAY ? env : null);
    });
  });
}

/** Resolves false when the browser could not be launched, so the caller can hand the URL to the user instead. */
async function openBrowser(url: string): Promise<boolean> {
  try {
    const desktopEnv = process.platform === "linux" ? await linuxDesktopEnv() : process.env;
    if (!desktopEnv) return false;
    // The browser outlives this server and has no use for the client secret.
    const env = { ...desktopEnv };
    delete env.ANALYTICS_CLIENT_SECRET;

    const [command, args]: [string, string[]] =
      process.platform === "darwin" ? ["open", [url]]
      : process.platform === "win32" ? ["rundll32", ["url.dll,FileProtocolHandler", url]]
      : ["xdg-open", [url]];

    return await new Promise<boolean>((resolve) => {
      // stdio must be ignored: stdout is the MCP channel.
      const child = spawn(command, args, { stdio: "ignore", detached: true, env });
      // Some openers stay alive as long as the browser does, so treat "still running" as success.
      const timer = setTimeout(() => resolve(true), 2_000);
      const done = (opened: boolean) => {
        clearTimeout(timer);
        resolve(opened);
      };
      child.on("error", () => done(false));
      child.on("exit", (exitCode) => done(exitCode === 0));
      child.unref();
    });
  } catch {
    return false;
  }
}

/**
 * Stops accepting connections at once, then cuts any still open. `close()` alone leaves existing
 * connections (browsers often hold spare ones) alive and able to send requests.
 */
function closeServers(servers: http.Server[]): void {
  servers.forEach((server) => server.close());
  setTimeout(() => servers.forEach((server) => server.closeAllConnections()), DRAIN_MS).unref();
}

/**
 * Calls `onExpired` once `ms` has passed, and returns a function that cancels it.
 * Both clocks are checked because plain timers pause while the computer sleeps.
 */
function startDeadline(ms: number, onExpired: () => void): () => void {
  const wallDeadline = Date.now() + ms;
  const monotonicDeadline = performance.now() + ms;
  const timer = setInterval(() => {
    if (Date.now() < wallDeadline && performance.now() < monotonicDeadline) return;
    clearInterval(timer);
    onExpired();
  }, Math.min(DEADLINE_CHECK_MS, ms));
  timer.unref();
  return () => clearInterval(timer);
}

/** Listens on the loopback interface only. The servers are unref'd so they never keep the process alive. */
async function listen(redirect: URL, handler: http.RequestListener): Promise<http.Server[]> {
  const port = Number(redirect.port || 80);
  const hosts =
    redirect.hostname === "localhost" ? ["127.0.0.1", "::1"] : [redirect.hostname.replace(/^\[|\]$/g, "")];
  const servers: http.Server[] = [];

  for (const host of hosts) {
    const server = http.createServer(handler);
    try {
      await new Promise<void>((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, host, resolve);
      });
    } catch (err) {
      const code = (err as NodeJS.ErrnoException).code;
      // A machine without IPv6 loopback can still use IPv4.
      if (host === "::1" && servers.length > 0 && (code === "EADDRNOTAVAIL" || code === "EAFNOSUPPORT")) continue;
      closeServers(servers);
      if (code === "EADDRINUSE") {
        throw new Error(
          `Port ${port} is in use, possibly by another instance of this server waiting for sign-in. ` +
            `Finish that sign-in and run the call again, or set OAUTH_REDIRECT_URI to a different registered URI.`,
        );
      }
      throw err;
    }
    server.unref();
    servers.push(server);
  }
  return servers;
}

/**
 * Starts the redirect listener and opens the Zoho consent page.
 * The returned `tokens` promise settles when the user finishes, or rejects after `lifetimeMs`.
 * Either way the listener and every connection to it are closed shortly afterwards.
 */
export async function startSignIn(settings: OAuthSettings, lifetimeMs: number): Promise<SignIn> {
  const redirect = new URL(settings.redirectUri);
  if (redirect.protocol !== "http:" || !LOOPBACK_HOSTS.includes(redirect.hostname)) {
    throw new Error("OAUTH_REDIRECT_URI must be an http URL on localhost, 127.0.0.1 or [::1].");
  }

  const codeVerifier = crypto.randomBytes(64).toString("base64url");
  const codeChallenge = crypto.createHash("sha256").update(codeVerifier).digest("base64url");
  const state = crypto.randomBytes(24).toString("base64url");

  let succeed!: (tokens: OAuthTokens) => void;
  let fail!: (err: Error) => void;
  const tokens = new Promise<OAuthTokens>((resolve, reject) => {
    succeed = resolve;
    fail = reject;
  });
  let handled = false;
  const tokenRequest = new AbortController();

  const servers = await listen(redirect, (req, res) => {
    // Any local process can send anything here; a parse error thrown in this handler would end the server.
    let url: URL;
    try {
      url = new URL(req.url ?? "/", redirect);
    } catch {
      return reply(res, 400, "Bad request.");
    }
    if (req.method !== "GET" || url.pathname !== redirect.pathname || handled) {
      return reply(res, 404, "Not found.");
    }

    const params = url.searchParams;
    // PKCE already protects against an injected code; a state that is present must still match.
    if (params.has("state") && params.get("state") !== state) {
      return reply(res, 400, "This sign-in link is out of date.");
    }

    const error = params.get("error");
    const code = params.get("code");
    if (!error && !code) return reply(res, 400, "Missing authorization code.");
    handled = true;

    const rejectSignIn = (err: Error) => {
      reply(res, 400, `Sign-in failed. ${err.message}`);
      fail(err);
    };

    if (error) {
      const reason = error.replace(/[^A-Za-z0-9_ ]/g, "").slice(0, 64);
      return rejectSignIn(new Error(`Zoho sign-in was not approved: ${reason}`));
    }

    // The client secret is only ever sent to the configured server, never to a host named in the redirect.
    const accountsServer = params.get("accounts-server");
    if (accountsServer) {
      const host = accountsServer.replace(/^https?:\/\//i, "").replace(/\/+$/, "").toLowerCase();
      if (host !== settings.accountsHost.toLowerCase()) {
        const where = DATA_CENTER_HOSTS.includes(host) ? ` (${host})` : "";
        return rejectSignIn(
          new Error(
            `Your Zoho account is in a different data center${where} than ${settings.accountsHost}. ` +
              "Set ACCOUNTS_SERVER_URL and ANALYTICS_SERVER_URL to match your account.",
          ),
        );
      }
    }

    exchangeCode(settings, code as string, codeVerifier, tokenRequest.signal).then(
      (result) => {
        reply(res, 200, "Signed in to Zoho Analytics. You can close this tab and return to your assistant.");
        succeed(result);
      },
      (err: Error) => rejectSignIn(err),
    );
  });

  const stopDeadline = startDeadline(lifetimeMs, () => fail(new Error("The sign-in link expired.")));
  const shutdown = () => {
    handled = true;
    stopDeadline();
    tokenRequest.abort();
    closeServers(servers);
  };
  tokens.then(shutdown, shutdown);

  try {
    const authUrl =
      `https://${settings.accountsHost}/oauth/v2/auth?` +
      querystring.stringify({
        client_id: settings.clientId,
        response_type: "code",
        redirect_uri: settings.redirectUri,
        scope: SCOPE,
        access_type: "offline",
        // Without this Zoho returns a refresh token only the first time the user approves the app.
        prompt: "consent",
        code_challenge_method: "S256",
        code_challenge: codeChallenge,
        state,
      });

    return { authUrl, browserOpened: await openBrowser(authUrl), tokens };
  } catch (err) {
    fail(err as Error);
    throw err;
  }
}
