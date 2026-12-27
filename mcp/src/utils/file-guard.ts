/**
 * Every path a tool reads from or writes to goes through here. It keeps file access inside
 * ALLOWED_FILE_ROOT (after following symlinks) and away from the stored sign-in.
 */
import fs from "fs";
import path from "path";
import { CREDENTIALS_MARKER, SECRET_DIR_NAME } from "../auth/token-store";

function configuredRoot(): string {
  const root = process.env.ALLOWED_FILE_ROOT;
  if (!root) {
    throw new Error(
      "The ALLOWED_FILE_ROOT environment variable is not configured. Please set it to a writable directory."
    );
  }
  return path.resolve(root);
}

/** True when `target` is `root` or lies beneath it. Both must already be real paths. */
function isInside(root: string, target: string): boolean {
  const relative = path.relative(root, target);
  return relative !== ".." && !relative.startsWith(".." + path.sep) && !path.isAbsolute(relative);
}

/** Matches by name, so that the folders of other server instances with a nested root are covered too. */
function isProtected(realPath: string): boolean {
  return realPath.split(path.sep).some((segment) => segment.toLowerCase() === SECRET_DIR_NAME);
}

/** Matches by content, so that hard links and copies of a credentials file are covered too. */
function isCredentialsFile(filePath: string): boolean {
  const head = Buffer.alloc(Buffer.byteLength(CREDENTIALS_MARKER));
  const fd = fs.openSync(filePath, "r");
  try {
    fs.readSync(fd, head, 0, head.length, 0);
  } finally {
    fs.closeSync(fd);
  }
  return head.toString("utf8") === CREDENTIALS_MARKER;
}

/**
 * Validates a file a tool is about to read. Relative paths are resolved against ALLOWED_FILE_ROOT.
 * Callers must open the returned path, not the one they were given.
 */
export function resolveReadablePath(input: string): string {
  const root = fs.realpathSync.native(configuredRoot());

  let real: string;
  try {
    real = fs.realpathSync.native(path.resolve(root, input));
  } catch {
    throw new Error(`File ${input} does not exist. Please provide a valid local file path.`);
  }

  if (!isInside(root, real)) {
    throw new Error(
      `The provided file path resolves outside the allowed file root directory (${root}). ` +
        `Please provide a file path that is within the allowed root.`
    );
  }
  if (!fs.statSync(real).isFile()) throw new Error(`${input} is not a regular file.`);
  if (isProtected(real) || isCredentialsFile(real)) {
    throw new Error("Access to the server's stored sign-in is not allowed.");
  }
  return real;
}

/** Creates (if needed) and validates a directory under ALLOWED_FILE_ROOT for a tool to write into. */
export function resolveOutputDir(...segments: string[]): string {
  const configured = configuredRoot();
  fs.mkdirSync(configured, { recursive: true });
  const root = fs.realpathSync.native(configured);

  const dir = path.join(root, ...segments);
  fs.mkdirSync(dir, { recursive: true });
  const real = fs.realpathSync.native(dir);

  if (!isInside(root, real) || isProtected(real)) {
    throw new Error(`Refusing to write to ${dir}: it resolves to a location outside the permitted area.`);
  }
  return real;
}

/** For caller-supplied IDs that become part of a file or directory name. */
export function safeNameSegment(value: string, label: string): string {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) {
    throw new Error(`Invalid ${label}: only letters, digits, "-" and "_" are allowed.`);
  }
  return value;
}
