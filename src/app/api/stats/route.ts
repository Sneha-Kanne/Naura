import { NextResponse } from "next/server";
import dbConnect from "@/src/lib/db";
import Task from "@/src/models/Task";
import ExtraLog from "@/src/models/ExtraLog";
import Config from "@/src/models/Config";
import { getUserId } from "@/src/lib/auth";

export async function GET() {
  try {
    await dbConnect();
    const userId = getUserId();
    if (!userId) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const now = new Date();
    const start = new Date(now);
    start.setHours(0, 0, 0, 0);
    start.setDate(start.getDate() - 6);

    const [completedCount, missedCount, extraCount, config, taskEvents, extraEvents] = await Promise.all([
      Task.countDocuments({ userId, status: "completed" }),
      Task.countDocuments({ userId, status: "missed" }),
      ExtraLog.countDocuments({ userId }),
      Config.findOne({ userId }).lean(),
      Task.find({ userId, $or: [{ completedAt: { $gte: start } }, { missedAt: { $gte: start } }] })
        .select("completedAt missedAt").lean(),
      ExtraLog.find({ userId, createdAt: { $gte: start } }).select("createdAt points").lean(),
    ]);

    const daily = new Map<string, number>();
    for (let offset = 0; offset < 7; offset++) {
      const day = new Date(start);
      day.setDate(start.getDate() + offset);
      daily.set(day.toISOString().slice(0, 10), 0);
    }

    for (const task of taskEvents) {
      const eventDate = task.completedAt || task.missedAt;
      if (!eventDate) continue;
      const key = new Date(eventDate).toISOString().slice(0, 10);
      if (daily.has(key)) daily.set(key, (daily.get(key) || 0) + (task.completedAt ? 1 : -1));
    }
    for (const log of extraEvents) {
      const key = new Date(log.createdAt).toISOString().slice(0, 10);
      if (daily.has(key)) daily.set(key, (daily.get(key) || 0) + (Number(log.points) || 0));
    }

    const currentScore = Number(config?.auraScore || 0);
    const netChanges = Array.from(daily.values());
    let runningScore = currentScore - netChanges.reduce((sum, value) => sum + value, 0);
    const chartData = Array.from(daily.entries()).map(([date, change]) => {
      runningScore += change;
      return { date, score: runningScore };
    });

    return NextResponse.json({ completedCount, missedCount, extraCount, chartData });
  } catch (error) {
    console.error("Fetch stats error:", error);
    return NextResponse.json({ error: "Failed to fetch stats" }, { status: 500 });
  }
}
