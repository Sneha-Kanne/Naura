import { NextResponse } from "next/server";
import { getUserId } from "@/src/lib/auth";
import { getStats } from "@/src/lib/store";

export async function GET() {
  try {
    const userId = await getUserId();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const stats = await getStats(userId);
    return NextResponse.json(stats);
  } catch (error) {
    console.error("Fetch stats error:", error);
    return NextResponse.json({ error: "Failed to fetch stats" }, { status: 500 });
  }
}

// Auth/DB-dependent route: never prerender at build time.
export const dynamic = "force-dynamic";

