import fs from "fs";
import path from "path";
import { randomUUID } from "crypto";

/**
 * Local file-backed storage used when `MONGODB_URI` is not configured.
 *
 * Each collection is a JSON array persisted at `<DATA_DIR>/<collection>.json`.
 * Writes are atomic (write temp file + rename). This replaces the previously
 * unused `localData.ts`, which was never wired into the app.
 */

export function getDataDir(): string {
  return process.env.NAURA_DATA_DIR || path.join(process.cwd(), "data");
}

function ensureDir(): void {
  const dir = getDataDir();
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function fileFor(collection: string): string {
  return path.join(getDataDir(), `${collection}.json`);
}

export function readCollection(collection: string): any[] {
  ensureDir();
  const filePath = fileFor(collection);
  if (!fs.existsSync(filePath)) return [];
  try {
    const raw = fs.readFileSync(filePath, "utf8");
    if (!raw.trim()) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    // Corrupt/unreadable file: treat as empty rather than crashing.
    return [];
  }
}

export function writeCollection(collection: string, data: any[]): void {
  ensureDir();
  const filePath = fileFor(collection);
  const tmp = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, filePath);
}

export function genId(): string {
  return randomUUID();
}

export function nowIso(): string {
  return new Date().toISOString();
}
