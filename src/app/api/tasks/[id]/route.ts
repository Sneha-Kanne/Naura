import { NextResponse } from "next/server";
import { getUserId } from "@/src/lib/auth";
import { findTask, updateTaskStatus, type TaskStatus } from "@/src/lib/store";

const VALID_STATUSES: readonly TaskStatus[] = ["pending", "completed", "missed"];

function isTaskStatus(value: unknown): value is TaskStatus {
  return typeof value === "string" && (VALID_STATUSES as readonly string[]).includes(value);
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const userId = await getUserId();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { id } = await params;

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const status = (body as { status?: unknown } | null)?.status;
    if (!isTaskStatus(status)) {
      return NextResponse.json(
        { error: `status must be one of: ${VALID_STATUSES.join(", ")}` },
        { status: 400 }
      );
    }

    const oldTask = await findTask(userId, id);
    if (!oldTask) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    // No-op: nothing to change.
    if (oldTask.status === status) {
      return NextResponse.json(oldTask);
    }

    const task = await updateTaskStatus(userId, id, status);
    if (!task) {
      return NextResponse.json({ error: "Task not found" }, { status: 404 });
    }

    return NextResponse.json(task);
  } catch (error) {
    console.error("Update task error:", error);
    return NextResponse.json({ error: "Failed to update task" }, { status: 500 });
  }
}

// Auth/DB-dependent route: never prerender at build time.
export const dynamic = "force-dynamic";
