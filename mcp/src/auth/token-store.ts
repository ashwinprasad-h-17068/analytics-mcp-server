/**
 * Persists the OAuth refresh token under ALLOWED_FILE_ROOT.
 *
 * The file tools also work inside ALLOWED_FILE_ROOT, so the file is protected in two ways:
 * utils/file-guard.ts refuses to read the directory or any file starting with CREDENTIALS_MARKER,
 * and the token is encrypted with a key derived from the client secret.
 */
import crypto from "crypto";
import fs from "fs";
import path from "path";

export const SECRET_DIR_NAME = ".zoho-analytics-mcp";
export const CREDENTIALS_MARKER = "ZOHO-ANALYTICS-MCP-CREDENTIALS-V1";
const CREDENTIALS_FILE_NAME = "credentials";

/** What a stored token belongs to. A token saved for one combination cannot be read with another. */
export interface CredentialsBinding {
  clientId: string;
  clientSecret: string;
  accountsHost: string;
}

function secretDir(): string {
  const root = process.env.ALLOWED_FILE_ROOT;
  if (!root) throw new Error("The ALLOWED_FILE_ROOT environment variable is not configured.");
  return path.join(path.resolve(root), SECRET_DIR_NAME);
}

const credentialsPath = (): string => path.join(secretDir(), CREDENTIALS_FILE_NAME);

const isMissing = (err: unknown): boolean => (err as NodeJS.ErrnoException)?.code === "ENOENT";

/** lstat that returns null for a missing path and rejects anything that is not of the expected kind (e.g. a symlink). */
function lstatExpected(target: string, kind: "file" | "directory"): fs.Stats | null {
  let stat: fs.Stats;
  try {
    stat = fs.lstatSync(target);
  } catch (err) {
    if (isMissing(err)) return null;
    throw err;
  }
  const matches = kind === "file" ? stat.isFile() : stat.isDirectory();
  if (!matches) throw new Error(`Refusing to use ${target}: expected a regular ${kind}.`);
  return stat;
}

function deriveKey(clientSecret: string, salt: Buffer): Buffer {
  return crypto.scryptSync(clientSecret, salt, 32);
}

const additionalData = (b: CredentialsBinding): Buffer => Buffer.from(`${b.clientId}\n${b.accountsHost}`);

export function hasStoredToken(): boolean {
  return lstatExpected(secretDir(), "directory") !== null && lstatExpected(credentialsPath(), "file") !== null;
}

/** Returns null when there is no token, or when the stored one belongs to a different client or data center. */
export function loadRefreshToken(binding: CredentialsBinding): string | null {
  if (!hasStoredToken()) return null;
  const [marker, body] = fs.readFileSync(credentialsPath(), "utf8").split("\n");
  try {
    if (marker !== CREDENTIALS_MARKER) throw new Error("unrecognised file format");
    const { salt, iv, tag, data } = JSON.parse(body);
    const decipher = crypto.createDecipheriv(
      "aes-256-gcm",
      deriveKey(binding.clientSecret, Buffer.from(salt, "base64")),
      Buffer.from(iv, "base64"),
      { authTagLength: 16 },
    );
    decipher.setAAD(additionalData(binding));
    decipher.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
  } catch {
    console.error("[auth] The stored sign-in does not match the current client credentials or is damaged; ignoring it.");
    return null;
  }
}

export function saveRefreshToken(binding: CredentialsBinding, refreshToken: string): void {
  const dir = secretDir();
  if (!lstatExpected(dir, "directory")) fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  lstatExpected(dir, "directory");
  fs.chmodSync(dir, 0o700);

  // Keeps the folder out of version control if ALLOWED_FILE_ROOT is inside a repository.
  try {
    fs.writeFileSync(path.join(dir, ".gitignore"), "*\n", { flag: "wx" });
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
  }

  const salt = crypto.randomBytes(16);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", deriveKey(binding.clientSecret, salt), iv, { authTagLength: 16 });
  cipher.setAAD(additionalData(binding));
  const data = Buffer.concat([cipher.update(refreshToken, "utf8"), cipher.final()]);
  const body = JSON.stringify({
    salt: salt.toString("base64"),
    iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"),
    data: data.toString("base64"),
  });

  // Write beside the target and rename, so a reader never sees a partial file.
  const tmp = path.join(dir, `.${CREDENTIALS_FILE_NAME}.${crypto.randomBytes(8).toString("hex")}.tmp`);
  try {
    fs.writeFileSync(tmp, `${CREDENTIALS_MARKER}\n${body}\n`, { mode: 0o600, flag: "wx" });
    fs.renameSync(tmp, credentialsPath());
  } finally {
    fs.rmSync(tmp, { force: true });
  }
}

export function clearRefreshToken(): void {
  if (hasStoredToken()) fs.rmSync(credentialsPath(), { force: true });
}
