/**
 * JWT signing/verification secret.
 *
 * There is intentionally no hardcoded fallback: if `JWT_SECRET` is unset we
 * throw, rather than signing/verifying with an insecure default.
 */
export function getJwtSecretString(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.trim().length === 0) {
    throw new Error(
      "JWT_SECRET environment variable is not set. " +
        "Set it to a long random string (see .env.example)."
    );
  }
  return secret;
}
