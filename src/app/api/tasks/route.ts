import { NextResponse } from "next/server";
import dbConnect from "@/src/lib/db";
import Task from "@/src/models/Task";
import { getUserId } from "@/src/lib/auth";

export async function GET() {
  try {
    await dbConnect();
    const userId = getUserId();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const tasks = await Task.find({ userId }).sort({ createdAt: -1 });
    return NextResponse.json(tasks);
  } catch (error) {
    console.error("Fetch tasks error:", error);
    return NextResponse.json({ error: "Failed to fetch tasks" }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    await dbConnect();
    const userId = getUserId();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const title = typeof body?.title === "string" ? body.title.trim() : "";
    const description = typeof body?.description === "string" ? body.description.trim() : "";
    if (!title || title.length > 160) {
      return NextResponse.json({ error: "Task title is required and must be 160 characters or fewer." }, { status: 400 });
    }
    if (description.length > 2000) {
      return NextResponse.json({ error: "Description must be 2,000 characters or fewer." }, { status: 400 });
    }

    let dueDate: Date | undefined;
    if (body?.dueDate !== undefined && body.dueDate !== null && body.dueDate !== "") {
      dueDate = new Date(body.dueDate);
      if (Number.isNaN(dueDate.getTime())) {
        return NextResponse.json({ error: "Please provide a valid due date." }, { status: 400 });
      }
    }

    const task = await Task.create({ userId, title, description, dueDate, status: "pending" });
    return NextResponse.json(task, { status: 201 });
  } catch (error) {
    console.error("Create task error:", error);
    return NextResponse.json({ error: "Failed to create task" }, { status: 500 });
  }
}
