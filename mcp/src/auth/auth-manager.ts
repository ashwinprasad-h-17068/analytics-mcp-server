/**
 * Makes sure a tool call has a usable Zoho sign-in before it runs.
 * Nothing here happens at server startup: the browser flow begins with the first tool call that needs it.
 */
import type { RequestHandlerExtra } from "@modelcontextprotocol/sdk/shared/protocol.js";
import type { ServerNotification, ServerRequest } from "@modelcontextprotocol/sdk/types.js";
import { config, endSession, getAccountsHost, hasAccessToken, startSession } from "../utils/apiUtil";
import { OAuthSettings, SignIn, startSignIn } from "./oauth-flow";
import { clearRefreshToken, hasStoredToken, loadRefreshToken, saveRefreshToken } from "./token-store";

export type ToolCallExtra = RequestHandlerExtra<ServerRequest, ServerNotification>;

const DEFAULT_REDIRECT_URI = "http://127.0.0.1:47811/callback";
/** Kept under the 60s request timeout many MCP hosts use, so the fallback link still reaches them. */
const DEFAULT_WAIT_SECONDS = 55;
/** How long the redirect listener stays up, independent of any single tool call. */
const SIGN_IN_LIFETIME_MS = 10 * 60_000;
const PROGRESS_INTERVAL_MS = 10_000;

interface PendingSignIn {
  signIn: SignIn;
  /** Resolves once the token is saved and the session is ready. */
  done: Promise<void>;
}

/** Shared by concurrent tool calls, so only one sign-in runs at a time. */
let pending: Promise<PendingSignIn> | null = null;

function getSettings(): OAuthSettings {
  return {
    clientId: config.CLIENTID || "",
    clientSecret: config.CLIENTSECRET || "",
    accountsHost: getAccountsHost(),
    redirectUri: process.env.OAUTH_REDIRECT_URI || DEFAULT_REDIRECT_URI,
  };
}

function getWaitMs(): number {
  const seconds = Number(process.env.OAUTH_WAIT_SECONDS || DEFAULT_WAIT_SECONDS);
  return (Number.isFinite(seconds) && seconds >= 0 ? seconds : DEFAULT_WAIT_SECONDS) * 1000;
}

function describe(err: unknown): string {
  if (err instanceof Error) return err.message;
  const message = (err as { errorMessage?: string } | null)?.errorMessage;
  return message ?? String(err);
}

const signInMessage = (authUrl: string): string =>
  "Zoho sign-in required. Ask the user to open this URL in a browser on the machine running the MCP server, " +
  `approve access, then run the same call again: ${authUrl}`;

/** Creates the session for a refresh token, discarding the stored copy if Zoho later rejects it. */
function openSession(settings: OAuthSettings, refreshToken: string) {
  return startSession(refreshToken, () => {
    // Another server instance may already have saved a newer token; leave that one alone.
    if (loadRefreshToken(settings) === refreshToken) clearRefreshToken();
  });
}

/** Returns true if the stored refresh token produced an access token. */
async function resumeSession(settings: OAuthSettings): Promise<boolean> {
  // Checking the file each time lets deleting it act as sign-out without a restart.
  if (hasStoredToken() && hasAccessToken()) return true;

  const refreshToken = loadRefreshToken(settings);
  if (!refreshToken) {
    endSession();
    return false;
  }

  const client = openSession(settings, refreshToken);
  try {
    client.accessToken = await client.getOauth();
    return true;
  } catch (err) {
    endSession();
    if ((err as { errorCode?: string } | null)?.errorCode === "invalid_code") return false;
    throw new Error(`Could not get an access token from Zoho: ${describe(err)}`);
  }
}

async function beginSignIn(settings: OAuthSettings): Promise<PendingSignIn> {
  const signIn = await startSignIn(settings, SIGN_IN_LIFETIME_MS);
  console.error(
    signIn.browserOpened
      ? "[auth] Opened the browser for Zoho sign-in."
      : `[auth] Could not open a browser. Sign in at: ${signIn.authUrl}`,
  );

  const done = signIn.tokens.then(({ refreshToken, accessToken }) => {
    saveRefreshToken(settings, refreshToken);
    openSession(settings, refreshToken).accessToken = accessToken;
    console.error("[auth] Signed in to Zoho.");
  });
  // `done` may settle after every caller has stopped waiting.
  done
    .catch((err) => console.error(`[auth] Sign-in failed: ${describe(err)}`))
    .finally(() => (pending = null));

  return { signIn, done };
}

/** Waits for `done`; returns false if the wait time runs out or the request is cancelled first. */
function waitFor(done: Promise<void>, extra: ToolCallExtra): Promise<boolean> {
  const progressToken = extra._meta?.progressToken;
  let ticks = 0;
  const report = () => {
    if (progressToken === undefined) return;
    extra
      .sendNotification({
        method: "notifications/progress",
        params: { progressToken, progress: ++ticks, message: "Waiting for you to approve the Zoho sign-in in your browser." },
      })
      .catch(() => undefined);
  };

  return new Promise((resolve, reject) => {
    report();
    const progress = setInterval(report, PROGRESS_INTERVAL_MS);
    const timer = setTimeout(() => finish(() => resolve(false)), getWaitMs());
    const onAbort = () => finish(() => resolve(false));
    function finish(settle: () => void) {
      clearInterval(progress);
      clearTimeout(timer);
      extra.signal.removeEventListener("abort", onAbort);
      settle();
    }
    extra.signal.addEventListener("abort", onAbort);
    done.then(
      () => finish(() => resolve(true)),
      (err) => finish(() => reject(err)),
    );
    if (extra.signal.aborted) onAbort();
  });
}

/** Returns null when the call may proceed, otherwise the message to send back instead of running it. */
export async function authorizeToolCall(extra: ToolCallExtra): Promise<string | null> {
  try {
    const settings = getSettings();
    if (!(await resumeSession(settings))) {
      if (!pending) {
        pending = beginSignIn(settings);
        pending.catch(() => (pending = null));
      }
      const { signIn, done } = await pending;

      // The user cannot act on a URL they have not seen, so don't wait if no browser opened.
      if (!signIn.browserOpened) return signInMessage(signIn.authUrl);
      if (!(await waitFor(done, extra))) return signInMessage(signIn.authUrl);
    }
    // A cancelled call must not run late: the caller may already have retried it.
    return extra.signal.aborted ? "The request was cancelled." : null;
  } catch (err) {
    console.error(`[auth] ${describe(err)}`);
    return `Zoho sign-in failed: ${describe(err)}`;
  }
}
