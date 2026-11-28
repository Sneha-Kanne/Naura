import { NextResponse } from "next/server";
import mongoose from "mongoose";
import dbConnect from "@/src/lib/db";
import Task from "@/src/models/Task";
import { updateAuraScore } from "@/src/lib/score";
import { getUserId } from "@/src/lib/auth";

export async function PATCH(
  request: Request,
  { params }: { params: { id: string } }
) {
  try {
    await dbConnect();
    const userId = getUserId();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const status = body?.status;
    if (!["pending", "completed", "missed"].includes(status)) {
      return NextResponse.json({ error: "Invalid task status." }, { status: 400 });
    }
    const { id } = params;
    if (!mongoose.isValidObjectId(id)) {
      return NextResponse.json({ error: "Invalid task ID." }, { status: 400 });
    }

    const oldTask = await Task.findOne({ _id: id, userId });
    if (!oldTask) return NextResponse.json({ error: "Task not found" }, { status: 404 });

    if (oldTask.status === status) return NextResponse.json(oldTask);

    let scoreChange = 0;
    if (oldTask.status === "pending") {
      if (status === "completed") scoreChange = 1;
      if (status === "missed") scoreChange = -1;
    } else if (oldTask.status === "completed" && status === "pending") {
      scoreChange = -1;
    } else if (oldTask.status === "missed" && status === "pending") {
      scoreChange = 1;
    }

    oldTask.status = status;
    oldTask.completedAt = status === "completed" ? new Date() : undefined;
    oldTask.missedAt = status === "missed" ? new Date() : undefined;
    await oldTask.save();

    if (scoreChange !== 0) await updateAuraScore(userId, scoreChange);
    return NextResponse.json(oldTask);
  } catch (error) {
    console.error("Update task error:", error);
    return NextResponse.json({ error: "Failed to update task" }, { status: 500 });
  }
}
