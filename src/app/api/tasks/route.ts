import { NextResponse } from "next/server";
import { getUserId } from "@/src/lib/auth";
import { listTasks, createTask } from "@/src/lib/store";

const MAX_TITLE_LENGTH = 500;
const MAX_DESCRIPTION_LENGTH = 5000;

export async function GET() {
  try {
    const userId = await getUserId();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const tasks = await listTasks(userId);
    return NextResponse.json(tasks);
  } catch (error) {
    console.error("Fetch tasks error:", error);
    return NextResponse.json({ error: "Failed to fetch tasks" }, { status: 500 });
  }
}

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

    const { title, description, dueDate } = (body ?? {}) as {
      title?: unknown;
      description?: unknown;
      dueDate?: unknown;
    };

    const trimmedTitle = typeof title === "string" ? title.trim() : "";
    if (!trimmedTitle) {
      return NextResponse.json({ error: "Title is required" }, { status: 400 });
    }
    if (trimmedTitle.length > MAX_TITLE_LENGTH) {
      return NextResponse.json({ error: `Title must be ≤ ${MAX_TITLE_LENGTH} characters` }, { status: 400 });
    }

    let descriptionText: string | undefined;
    if (description !== undefined && description !== null && description !== "") {
      if (typeof description !== "string") {
        return NextResponse.json({ error: "Description must be a string" }, { status: 400 });
      }
      if (description.length > MAX_DESCRIPTION_LENGTH) {
        return NextResponse.json({ error: `Description must be ≤ ${MAX_DESCRIPTION_LENGTH} characters` }, { status: 400 });
      }
      descriptionText = description;
    }

    let dueDateIso: string | null = null;
    if (dueDate !== undefined && dueDate !== null && dueDate !== "") {
      const d = new Date(dueDate as string | number);
      if (isNaN(d.getTime())) {
        return NextResponse.json({ error: "Invalid dueDate" }, { status: 400 });
      }
      dueDateIso = d.toISOString();
    }

    const task = await createTask({
      userId,
      title: trimmedTitle,
      description: descriptionText,
      dueDate: dueDateIso,
    });

    return NextResponse.json(task, { status: 201 });
  } catch (error) {
    console.error("Create task error:", error);
    return NextResponse.json({ error: "Failed to create task" }, { status: 500 });
  }
}

// Auth/DB-dependent route: never prerender at build time.
export const dynamic = "force-dynamic";

