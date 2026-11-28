import { scryptSync, timingSafeEqual } from "node:crypto";

const HASH_PREFIX = "scrypt$";
const KEY_LENGTH = 64;

/**
 * Naura currently uses a passphrase as the account identifier. A stable,
 * server-peppered scrypt derivation preserves that legacy sign-in model while
 * preventing new passwords from being stored as readable text.
 *
 * Keep PASSWORD_PEPPER stable and private. Changing it invalidates all hashes.
 */
function getPepper(): string {
  const pepper = process.env.PASSWORD_PEPPER;
  if (!pepper || pepper.length < 32) {
    throw new Error("PASSWORD_PEPPER must be configured with at least 32 characters.");
  }
  return pepper;
}

export function hashPassword(password: string): string {
  const derived = scryptSync(password, getPepper(), KEY_LENGTH);
  return HASH_PREFIX + derived.toString("hex");
}

export function isPasswordHash(value: string): boolean {
  return value.startsWith(HASH_PREFIX);
}

export function verifyPassword(password: string, storedValue: string): boolean {
  if (!isPasswordHash(storedValue)) {
    // Compatibility for existing accounts; the caller upgrades the value
    // immediately after a successful legacy login.
    const candidate = Buffer.from(password);
    const stored = Buffer.from(storedValue);
    return candidate.length === stored.length && timingSafeEqual(candidate, stored);
  }

  const expectedHex = storedValue.slice(HASH_PREFIX.length);
  if (!/^[a-f0-9]{128}$/i.test(expectedHex)) return false;
  const expected = Buffer.from(expectedHex, "hex");
  const actual = scryptSync(password, getPepper(), KEY_LENGTH);
  return timingSafeEqual(actual, expected);
}
