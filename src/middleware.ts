import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import * as jose from "jose";

export async function middleware(request: NextRequest) {
  const authCookie = request.cookies.get("naura_auth");
  const { pathname } = request.nextUrl;

  if (pathname === "/" || pathname === "/locked" || pathname === "/api/auth/unlock") {
    return NextResponse.next();
  }

  let isAuthenticated = false;
  if (authCookie) {
    try {
      const secret = process.env.JWT_SECRET;
      if (!secret || secret.length < 32) throw new Error("JWT_SECRET is not configured.");
      await jose.jwtVerify(authCookie.value, new TextEncoder().encode(secret));
      isAuthenticated = true;
    } catch {
      isAuthenticated = false;
    }
  }

  if (!isAuthenticated) {
    if (pathname.startsWith("/api")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.redirect(new URL("/", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/dashboard/:path*", "/api/:path*"],
};
