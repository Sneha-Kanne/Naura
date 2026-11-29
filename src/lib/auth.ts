import { cookies } from "next/headers";
import jwt from "jsonwebtoken";
import { getJwtSecretString } from "@/src/lib/jwtSecret";

/**
 * Verify the `naura_auth` cookie and return the authenticated user id.
 * Returns `null` when the cookie is missing, invalid, or expired.
 */
export async function getUserId(): Promise<string | null> {
    let token: string | undefined;
    try {
        const cookieStore = await cookies();
        token = cookieStore.get("naura_auth")?.value;
    } catch {
        return null;
    }
    if (!token) return null;

    try {
        const decoded = jwt.verify(token, getJwtSecretString()) as { userId?: unknown };
        return typeof decoded.userId === "string" && decoded.userId.length > 0
            ? decoded.userId
            : null;
    } catch {
        return null;
    }
}
