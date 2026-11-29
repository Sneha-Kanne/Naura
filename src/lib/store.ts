import dbConnect from "@/src/lib/db";
import User from "@/src/models/User";
import Task from "@/src/models/Task";
import ExtraLog from "@/src/models/ExtraLog";
import { readCollection, writeCollection, genId, nowIso } from "@/src/lib/localStore";
import { verifyPassword, hashPassword, isHashed } from "@/src/lib/passwords";

// Mongoose's TypeScript types shifted between minor versions; cast models to `any`
// to keep the data-access code stable across mongoose upgrades.
const UserAny = User as any;
const TaskAny = Task as any;
const ExtraLogAny = ExtraLog as any;

/**
 * Data access layer.
 *
 * Two interchangeable backends are selected at runtime:
 *  - MongoDB (mongoose) when `MONGODB_URI` is set.
 *  - Local JSON files (see `localStore.ts`) otherwise.
 *
 * Route handlers depend only on this module, not on mongoose or fs directly.
 */

export type TaskStatus = "pending" | "completed" | "missed";

export interface UserRecord {
  _id: string;
  password: string;
  createdAt: string;
}

export interface TaskRecord {
  _id: string;
  userId: string;
  title: string;
  description?: string;
  dueDate?: string | null;
  status: TaskStatus;
  createdAt: string;
  completedAt?: string | null;
  missedAt?: string | null;
}

export interface ExtraLogRecord {
  _id: string;
  userId: string;
  description: string;
  points: number;
  createdAt: string;
}

export interface StatsResult {
  completedCount: number;
  missedCount: number;
  extraCount: number;
  chartData: { date: string; score: number }[];
}

function mongoEnabled(): boolean {
  return !!process.env.MONGODB_URI && process.env.MONGODB_URI.trim().length > 0;
}

function idOf(value: any): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "object" && typeof value.toString === "function") return value.toString();
  return String(value);
}

function isoOf(value: any): string | null {
  if (value === null || value === undefined || value === "") return null;
  const d = value instanceof Date ? value : new Date(value);
  return isNaN(d.getTime()) ? null : d.toISOString();
}

// ---------------------------------------------------------------------------
// Users
// ---------------------------------------------------------------------------

function mapUser(doc: any): UserRecord {
  return {
    _id: idOf(doc._id),
    password: doc.password,
    createdAt: isoOf(doc.createdAt) ?? new Date(0).toISOString(),
  };
}

export async function listUsers(): Promise<UserRecord[]> {
  if (mongoEnabled()) {
    await dbConnect();
    const docs = await UserAny.find({}).lean();
    return docs.map(mapUser);
  }
  return readCollection("users").map(mapUser);
}

export async function createUser(passwordHash: string): Promise<UserRecord> {
  if (mongoEnabled()) {
    await dbConnect();
    const doc = await UserAny.create({ password: passwordHash });
    return mapUser(doc.toObject ? doc.toObject() : doc);
  }
  const user: UserRecord = { _id: genId(), password: passwordHash, createdAt: nowIso() };
  const users = readCollection("users");
  users.push(user);
  writeCollection("users", users);
  return user;
}

export async function updateUserPassword(userId: string, passwordHash: string): Promise<void> {
  if (mongoEnabled()) {
    await dbConnect();
    await UserAny.updateOne({ _id: userId }, { $set: { password: passwordHash } });
    return;
  }
  const users = readCollection("users");
  const idx = users.findIndex((u) => idOf(u._id) === userId);
  if (idx !== -1) {
    users[idx].password = passwordHash;
    writeCollection("users", users);
  }
}

/**
 * Find a user by their (plaintext input) password. Scans all users because
 * stored values are salted hashes. Re-hashes legacy plaintext records on match.
 */
export async function findUserByPassword(password: string): Promise<UserRecord | null> {
  if (!password) return null;
  const users = await listUsers();
  for (const user of users) {
    const ok = await verifyPassword(password, user.password);
    if (ok) {
      if (!isHashed(user.password)) {
        try {
          await updateUserPassword(user._id, await hashPassword(password));
          return { ...user, password: "(rehashed)" };
        } catch {
          // Re-hash is best-effort; authentication itself succeeded.
        }
      }
      return user;
    }
  }
  return null;
}

export async function userWithPasswordExists(password: string): Promise<boolean> {
  return (await findUserByPassword(password)) !== null;
}

// ---------------------------------------------------------------------------
// Tasks
// ---------------------------------------------------------------------------

function mapTask(doc: any): TaskRecord {
  return {
    _id: idOf(doc._id),
    userId: idOf(doc.userId),
    title: doc.title ?? "",
    description: doc.description ?? undefined,
    dueDate: isoOf(doc.dueDate),
    status: (doc.status as TaskStatus) ?? "pending",
    createdAt: isoOf(doc.createdAt) ?? new Date(0).toISOString(),
    completedAt: isoOf(doc.completedAt),
    missedAt: isoOf(doc.missedAt),
  };
}

export async function listTasks(userId: string): Promise<TaskRecord[]> {
  if (mongoEnabled()) {
    await dbConnect();
    const docs = await TaskAny.find({ userId }).sort({ createdAt: -1 }).lean();
    return docs.map(mapTask);
  }
  const tasks = readCollection("tasks").map(mapTask).filter((t) => t.userId === userId);
  tasks.sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  return tasks;
}

export async function createTask(input: {
  userId: string;
  title: string;
  description?: string;
  dueDate?: string | null;
}): Promise<TaskRecord> {
  const createdAt = nowIso();
  if (mongoEnabled()) {
    await dbConnect();
    const doc = await TaskAny.create({
      userId: input.userId,
      title: input.title,
      description: input.description,
      dueDate: input.dueDate ? new Date(input.dueDate) : null,
      status: "pending",
      createdAt,
    });
    return mapTask(doc.toObject ? doc.toObject() : doc);
  }
  const task: TaskRecord = {
    _id: genId(),
    userId: input.userId,
    title: input.title,
    description: input.description,
    dueDate: input.dueDate ? new Date(input.dueDate).toISOString() : null,
    status: "pending",
    createdAt,
    completedAt: null,
    missedAt: null,
  };
  const tasks = readCollection("tasks");
  tasks.push(task);
  writeCollection("tasks", tasks);
  return task;
}

export async function findTask(userId: string, id: string): Promise<TaskRecord | null> {
  if (!id) return null;
  if (mongoEnabled()) {
    await dbConnect();
    try {
      const doc = await TaskAny.findOne({ _id: id, userId }).lean();
      return doc ? mapTask(doc) : null;
    } catch {
      return null; // e.g. malformed ObjectId
    }
  }
  const found = readCollection("tasks").map(mapTask).find((t) => t._id === id && t.userId === userId);
  return found ?? null;
}

export async function updateTaskStatus(
  userId: string,
  id: string,
  status: TaskStatus,
  at: Date = new Date()
): Promise<TaskRecord | null> {
  const iso = at.toISOString();
  const timestamps =
    status === "completed"
      ? { completedAt: iso, missedAt: null }
      : status === "missed"
      ? { completedAt: null, missedAt: iso }
      : { completedAt: null, missedAt: null };

  if (mongoEnabled()) {
    await dbConnect();
    try {
      const doc = await TaskAny.findOneAndUpdate(
        { _id: id, userId },
        { $set: { status, ...timestamps } },
        { new: true }
      ).lean();
      return doc ? mapTask(doc) : null;
    } catch {
      return null;
    }
  }
  const tasks = readCollection("tasks");
  const idx = tasks.findIndex((t) => idOf(t._id) === id && idOf(t.userId) === userId);
  if (idx === -1) return null;
  tasks[idx] = { ...tasks[idx], status, ...timestamps };
  writeCollection("tasks", tasks);
  return mapTask(tasks[idx]);
}

/** Mark all pending tasks with a dueDate in the past as missed. Returns count. */
export async function markOverdueMissed(userId: string, now: Date = new Date()): Promise<number> {
  const nowMs = now.getTime();
  const missedAt = now.toISOString();

  if (mongoEnabled()) {
    await dbConnect();
    const overdue = await TaskAny.find({
      userId,
      status: "pending",
      dueDate: { $lt: now },
    }).lean();
    if (overdue.length === 0) return 0;
    const ids = overdue.map((t: any) => t._id);
    await TaskAny.updateMany(
      { _id: { $in: ids }, userId },
      { $set: { status: "missed", missedAt, completedAt: null } }
    );
    return overdue.length;
  }

  const tasks = readCollection("tasks");
  let count = 0;
  const updated = tasks.map((t) => {
    const due = t.dueDate ? new Date(t.dueDate).getTime() : NaN;
    const match =
      idOf(t.userId) === userId &&
      t.status === "pending" &&
      !isNaN(due) &&
      due < nowMs;
    if (match) {
      count++;
      return { ...t, status: "missed", missedAt, completedAt: null };
    }
    return t;
  });
  if (count > 0) writeCollection("tasks", updated);
  return count;
}

export async function countByStatus(userId: string, status: TaskStatus): Promise<number> {
  if (mongoEnabled()) {
    await dbConnect();
    return TaskAny.countDocuments({ userId, status });
  }
  return readCollection("tasks").filter((t) => idOf(t.userId) === userId && t.status === status).length;
}

// ---------------------------------------------------------------------------
// Extra work logs
// ---------------------------------------------------------------------------

function mapExtra(doc: any): ExtraLogRecord {
  return {
    _id: idOf(doc._id),
    userId: idOf(doc.userId),
    description: doc.description ?? "",
    points: typeof doc.points === "number" ? doc.points : 1,
    createdAt: isoOf(doc.createdAt) ?? new Date(0).toISOString(),
  };
}

export async function createExtraLog(input: {
  userId: string;
  description: string;
  points?: number;
}): Promise<ExtraLogRecord> {
  const createdAt = nowIso();
  const points = typeof input.points === "number" && isFinite(input.points) ? input.points : 1;
  if (mongoEnabled()) {
    await dbConnect();
    const doc = await ExtraLogAny.create({
      userId: input.userId,
      description: input.description,
      points,
      createdAt,
    });
    return mapExtra(doc.toObject ? doc.toObject() : doc);
  }
  const log: ExtraLogRecord = { _id: genId(), userId: input.userId, description: input.description, points, createdAt };
  const logs = readCollection("extraLogs");
  logs.push(log);
  writeCollection("extraLogs", logs);
  return log;
}

export async function listExtraLogs(userId: string): Promise<ExtraLogRecord[]> {
  if (mongoEnabled()) {
    await dbConnect();
    const docs = await ExtraLogAny.find({ userId }).sort({ createdAt: -1 }).lean();
    return docs.map(mapExtra);
  }
  const logs = readCollection("extraLogs").map(mapExtra).filter((l) => l.userId === userId);
  logs.sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  return logs;
}

export async function countExtraLogs(userId: string): Promise<number> {
  if (mongoEnabled()) {
    await dbConnect();
    return ExtraLogAny.countDocuments({ userId });
  }
  return readCollection("extraLogs").filter((l) => idOf(l.userId) === userId).length;
}

// (kept for API completeness; scoring sums `points` via `sumExtraPoints`.)
// ---------------------------------------------------------------------------
// Scoring (derived from source of truth; no separate stored counter)
// ---------------------------------------------------------------------------

/** Aura = completed tasks − missed tasks + extra-work points. */
export async function getAuraScore(userId: string): Promise<number> {
  const [completed, missed, extraPoints] = await Promise.all([
    countByStatus(userId, "completed"),
    countByStatus(userId, "missed"),
    sumExtraPoints(userId),
  ]);
  return completed - missed + extraPoints;
}

async function sumExtraPoints(userId: string): Promise<number> {
  const logs = await listExtraLogs(userId);
  return logs.reduce((sum, l) => sum + (isFinite(l.points) ? l.points : 0), 0);
}

// ---------------------------------------------------------------------------
// Stats + real 7-day aura chart (no random data)
// ---------------------------------------------------------------------------

interface ScoreEvent {
  time: number; // ms epoch
  delta: number;
}

function toMillis(v: string | null | undefined): number {
  if (!v) return NaN;
  const t = new Date(v).getTime();
  return isNaN(t) ? NaN : t;
}

function startOfDay(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
}

/** Format a local Date as YYYY-MM-DD (not UTC). */
function ymd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export async function getStats(userId: string, now: Date = new Date()): Promise<StatsResult> {
  const [tasks, extras] = await Promise.all([listTasks(userId), listExtraLogs(userId)]);

  const completedCount = tasks.filter((t) => t.status === "completed").length;
  const missedCount = tasks.filter((t) => t.status === "missed").length;
  const extraCount = extras.length;
  const extraPoints = extras.reduce((s, e) => s + (isFinite(e.points) ? e.points : 0), 0);
  const currentScore = completedCount - missedCount + extraPoints;

  // Build score events from source data.
  const events: ScoreEvent[] = [];
  for (const t of tasks) {
    if (t.status === "completed") {
      const time = toMillis(t.completedAt) || toMillis(t.createdAt);
      if (!isNaN(time)) events.push({ time, delta: 1 });
    } else if (t.status === "missed") {
      const time = toMillis(t.missedAt) || toMillis(t.createdAt);
      if (!isNaN(time)) events.push({ time, delta: -1 });
    }
  }
  for (const e of extras) {
    const time = toMillis(e.createdAt);
    if (!isNaN(time)) events.push({ time, delta: isFinite(e.points) ? e.points : 0 });
  }

  const chartData = buildSevenDayChart(events, currentScore, now);

  return { completedCount, missedCount, extraCount, chartData };
}

function buildSevenDayChart(
  events: ScoreEvent[],
  currentScore: number,
  now: Date
): { date: string; score: number }[] {
  const nowMs = now.getTime();

  // Window start: local midnight, 6 days ago.
  const windowStartDate = startOfDay(now);
  windowStartDate.setDate(windowStartDate.getDate() - 6);
  const windowStart = windowStartDate.getTime();

  // Score at start of the 7-day window = current − everything inside window.
  const inWindow = events.filter((e) => e.time >= windowStart && e.time <= nowMs);
  let running = currentScore - inWindow.reduce((s, e) => s + e.delta, 0);

  const chart: { date: string; score: number }[] = [];
  for (let i = 0; i < 7; i++) {
    const dayStartDate = new Date(windowStartDate);
    dayStartDate.setDate(dayStartDate.getDate() + i); // handles DST correctly
    const dayEndDate = new Date(dayStartDate);
    dayEndDate.setDate(dayEndDate.getDate() + 1);
    const dayStart = dayStartDate.getTime();
    const dayEnd = dayEndDate.getTime();

    const dayDelta = inWindow
      .filter((e) => e.time >= dayStart && e.time < dayEnd && e.time <= nowMs)
      .reduce((s, e) => s + e.delta, 0);
    running += dayDelta;
    chart.push({ date: ymd(dayStartDate), score: running });
  }
  return chart;
}

