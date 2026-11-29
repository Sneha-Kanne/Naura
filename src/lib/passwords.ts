import { randomBytes, scrypt, timingSafeEqual, createHash } from "crypto";
import { promisify } from "util";

/**
 * Password hashing using Node's built-in scrypt (no third-party dependency).
 *
 * Stored format: `scrypt$<saltHex>$<derivedKeyHex>`.
 *
 * Backwards compatibility: accounts created before hashing was introduced may
 * still have a plaintext password stored. `verifyPassword` accepts those and
 * the caller re-hashes on successful login (see `findUserByPassword`).
 */

const scryptAsync = promisify(scrypt) as (
  password: string | Buffer,
  salt: string | Buffer,
  keylen: number
) => Promise<Buffer>;

const KEY_LENGTH = 64;
const SALT_BYTES = 16;
const SCHEME = "scrypt";

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_BYTES).toString("hex");
  const derivedKey = await scryptAsync(password, salt, KEY_LENGTH);
  return `${SCHEME}$${salt}$${derivedKey.toString("hex")}`;
}

/** Constant-time comparison of two strings regardless of length. */
function constantTimeEqual(a: string, b: string): boolean {
  const ah = createHash("sha256").update(a, "utf8").digest();
  const bh = createHash("sha256").update(b, "utf8").digest();
  return timingSafeEqual(ah, bh);
}

export async function verifyPassword(
  password: string,
  stored: string | undefined | null
): Promise<boolean> {
  if (!stored || typeof stored !== "string" || !password) return false;

  // Legacy plaintext (pre-hashing) record.
  if (!stored.startsWith(`${SCHEME}$`)) {
    return constantTimeEqual(stored, password);
  }

  const parts = stored.split("$");
  if (parts.length !== 3) return false;
  const [, salt, hashHex] = parts;
  if (!salt || !hashHex) return false;

  let expected: Buffer;
  try {
    expected = Buffer.from(hashHex, "hex");
  } catch {
    return false;
  }

  const derivedKey = await scryptAsync(password, salt, KEY_LENGTH);
  if (expected.length !== derivedKey.length) return false;
  return timingSafeEqual(expected, derivedKey);
}

/** True if `stored` is a hash produced by `hashPassword`. */
export function isHashed(stored: string | undefined | null): boolean {
  return typeof stored === "string" && stored.startsWith(`${SCHEME}$`);
}
