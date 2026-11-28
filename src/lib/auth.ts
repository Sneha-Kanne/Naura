import { cookies } from "next/headers";
import jwt from "jsonwebtoken";

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("JWT_SECRET must be configured with at least 32 characters.");
  }
  return secret;
}

export function getUserId(): string | null {
  try {
    const cookieStore = cookies();
    const token = cookieStore.get("naura_auth")?.value;
    if (!token) return null;

    const decoded = jwt.verify(token, getJwtSecret()) as { userId?: string };
    return typeof decoded.userId === "string" ? decoded.userId : null;
  } catch {
    return null;
  }
}
