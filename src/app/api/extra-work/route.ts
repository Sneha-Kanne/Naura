import { NextResponse } from "next/server";
import { getUserId } from "@/src/lib/auth";
import { createExtraLog } from "@/src/lib/store";

const MAX_DESCRIPTION_LENGTH = 5000;

export async function POST(request: Request) {
  try {
    const userId = await getUserId();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const { description } = (body ?? {}) as { description?: unknown };
    const trimmed = typeof description === "string" ? description.trim() : "";
    if (!trimmed) {
      return NextResponse.json({ error: "Description is required" }, { status: 400 });
    }
    if (trimmed.length > MAX_DESCRIPTION_LENGTH) {
      return NextResponse.json({ error: `Description must be ≤ ${MAX_DESCRIPTION_LENGTH} characters` }, { status: 400 });
    }

    // Unexpected wins are worth exactly +1 Aura. The client cannot set `points`.
    const log = await createExtraLog({ userId, description: trimmed, points: 1 });

    return NextResponse.json(log, { status: 201 });
  } catch (error) {
    console.error("Log extra work error:", error);
    return NextResponse.json({ error: "Failed to log extra work" }, { status: 500 });
  }
}

// Auth/DB-dependent route: never prerender at build time.
export const dynamic = "force-dynamic";

