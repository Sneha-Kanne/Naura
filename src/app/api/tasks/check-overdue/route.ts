import { NextResponse } from "next/server";
import dbConnect from "@/src/lib/db";
import Task from "@/src/models/Task";
import { updateAuraScore } from "@/src/lib/score";
import { getUserId } from "@/src/lib/auth";

export async function POST() {
  try {
    await dbConnect();
    const userId = getUserId();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const now = new Date();
    const result = await Task.updateMany(
      { userId, status: "pending", dueDate: { $lt: now } },
      { $set: { status: "missed", missedAt: now } }
    );

    if (result.modifiedCount > 0) {
      await updateAuraScore(userId, -result.modifiedCount);
    }
    return NextResponse.json({ updatedCount: result.modifiedCount });
  } catch (error) {
    console.error("Overdue check error:", error);
    return NextResponse.json({ error: "Failed to check overdue tasks" }, { status: 500 });
  }
}
