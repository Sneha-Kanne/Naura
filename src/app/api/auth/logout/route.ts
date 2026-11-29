import { NextResponse } from "next/server";

export async function POST() {
  const response = NextResponse.json({ success: true });
  
  response.cookies.set("naura_auth", "", {
    httpOnly: true,
    expires: new Date(0),
    path: "/",
  });

  return response;
}

// Never prerender at build time.
export const dynamic = "force-dynamic";

