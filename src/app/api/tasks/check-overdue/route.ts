import { NextResponse } from "next/server";
import { getUserId } from "@/src/lib/auth";
import { markOverdueMissed } from "@/src/lib/store";

export async function POST() {
  try {
    const userId = await getUserId();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    // Pending tasks past their dueDate become "missed".
    const updatedCount = await markOverdueMissed(userId, new Date());

    return NextResponse.json({ updatedCount });
  } catch (error) {
    console.error("Overdue check error:", error);
    return NextResponse.json({ error: "Failed to check overdue tasks" }, { status: 500 });
  }
}

// Auth/DB-dependent route: never prerender at build time.
export const dynamic = "force-dynamic";

