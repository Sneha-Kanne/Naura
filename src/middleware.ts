import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import * as jose from "jose";
import { getJwtSecretString } from "@/src/lib/jwtSecret";

// Paths that never require an authenticated session.
const PUBLIC_PATHS = new Set([
  "/",
  "/locked",
  "/api/auth/unlock",
  "/api/auth/check", // landing-page "is this password taken?" probe
  "/api/auth/logout", // always allow clearing the cookie
]);

export async function middleware(request: NextRequest) {
  const authCookie = request.cookies.get("naura_auth");
  const { pathname } = request.nextUrl;

  // Public paths
  if (PUBLIC_PATHS.has(pathname)) {
    return NextResponse.next();
  }

  // Protected paths
  let isAuthenticated = false;
  if (authCookie) {
    try {
      const secret = new TextEncoder().encode(getJwtSecretString());
      await jose.jwtVerify(authCookie.value, secret);
      isAuthenticated = true;
    } catch (error) {
      // Invalid/expired token or misconfigured secret: treat as unauthenticated.
      console.error("Middleware auth error:", error);
    }
  }

  if (!isAuthenticated) {
    // If it's an API route, return 401
    if (pathname.startsWith("/api")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    // Otherwise redirect to landing
    return NextResponse.redirect(new URL("/", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/api/:path*"],
};
