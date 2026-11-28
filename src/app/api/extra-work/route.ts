import { NextResponse } from "next/server";
import dbConnect from "@/src/lib/db";
import ExtraLog from "@/src/models/ExtraLog";
import { updateAuraScore } from "@/src/lib/score";
import { getUserId } from "@/src/lib/auth";

export async function POST(request: Request) {
  try {
    await dbConnect();
    const userId = getUserId();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const description = typeof body?.description === "string" ? body.description.trim() : "";
    if (!description || description.length > 300) {
      return NextResponse.json({ error: "Describe your extra work in 1–300 characters." }, { status: 400 });
    }

    const log = await ExtraLog.create({ userId, description, points: 1 });
    await updateAuraScore(userId, 1);
    return NextResponse.json(log, { status: 201 });
  } catch (error) {
    console.error("Log extra work error:", error);
    return NextResponse.json({ error: "Failed to log extra work" }, { status: 500 });
  }
}
