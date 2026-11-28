import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const HASH_PREFIX = "scrypt$";
const KEY_LENGTH = 64;

function getPepper(): string {
  const pepper = process.env.PASSWORD_PEPPER;
  if (!pepper || pepper.length < 32) {
    throw new Error("PASSWORD_PEPPER must be configured with at least 32 characters.");
  }
  return pepper;
}

/** A stable, keyed lookup value lets Naura retain passphrase-based sign-in. */
export function getPasswordLookup(password: string): string {
  return createHmac("sha256", getPepper()).update(password, "utf8").digest("hex");
}

/** Each password hash gets a fresh random salt; the pepper remains server-only. */
export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const derived = scryptSync(password, Buffer.concat([salt, Buffer.from(getPepper())]), KEY_LENGTH);
  return HASH_PREFIX + salt.toString("hex") + "$" + derived.toString("hex");
}

export function verifyPassword(password: string, storedValue: string): boolean {
  if (!storedValue.startsWith(HASH_PREFIX)) {
    const candidate = Buffer.from(password);
    const stored = Buffer.from(storedValue);
    return candidate.length === stored.length && timingSafeEqual(candidate, stored);
  }

  const parts = storedValue.split("$");
  if (parts.length !== 3 || !/^[a-f0-9]{32}$/i.test(parts[1]) || !/^[a-f0-9]{128}$/i.test(parts[2])) {
    return false;
  }
  const salt = Buffer.from(parts[1], "hex");
  const expected = Buffer.from(parts[2], "hex");
  const actual = scryptSync(password, Buffer.concat([salt, Buffer.from(getPepper())]), KEY_LENGTH);
  return timingSafeEqual(actual, expected);
}
