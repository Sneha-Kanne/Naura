import { NextResponse } from "next/server";
import { userWithPasswordExists } from "@/src/lib/store";

export async function POST(request: Request) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ exists: false });
    }

    const { password } = (body ?? {}) as { password?: unknown };
    if (!password || typeof password !== "string") {
      return NextResponse.json({ exists: false });
    }

    const exists = await userWithPasswordExists(password);
    return NextResponse.json({ exists });
  } catch (error) {
    console.error("Check password error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// Reads persisted user data; never prerender at build time.
export const dynamic = "force-dynamic";

