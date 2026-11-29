import { NextResponse } from "next/server";
import { getUserId } from "@/src/lib/auth";
import { getAuraScore } from "@/src/lib/store";

export async function GET() {
  try {
    const userId = await getUserId();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const auraScore = await getAuraScore(userId);
    return NextResponse.json({ auraScore });
  } catch (error) {
    console.error("Fetch score error:", error);
    return NextResponse.json({ error: "Failed to fetch score" }, { status: 500 });
  }
}

// Auth/DB-dependent route: never prerender at build time.
export const dynamic = "force-dynamic";

