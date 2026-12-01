# Naura

Naura is a full-stack productivity web app for building discipline and consistency. You create and manage tasks with optional deadlines, track overdue work, and watch progress through a scoring system called **Aura**.

Everything in this README describes what the code actually does; nothing here is aspirational.

---

## What it does

- **Tasks:** create a task (`title`, optional `description`, optional `dueDate`); each task has `status` ∈ `pending` | `completed` | `missed`.
- **Status transitions:** any task can move between `pending`, `completed`, and `missed` in any direction; `completedAt` / `missedAt` timestamps are set/cleared accordingly. Re-setting the same status is a no-op.
- **Overdue:** `POST /api/tasks/check-overdue` marks every `pending` task whose `dueDate` is in the past as `missed`. Tasks without a `dueDate` are never overdue.
- **Unexpected wins:** log extra productive work (`description`); each entry is worth exactly **+1 Aura**.
- **Per-user isolation:** every record is scoped to the authenticated user; users can't read or modify each other's data.
- **Real analytics:** completed/missed/extra counts plus a genuine 7-day aura trend. No random or fabricated numbers.

---

## Aura scoring (exact formula)

```
auraScore = (number of `completed` tasks)
          − (number of `missed` tasks)
          + (sum of `points` over extra-work logs)
```

The score is **computed from the underlying data on each read**, not stored in a separate counter, so it cannot drift. `POST /api/extra-work` always writes `points = 1`, and `points` cannot be set by the client. (`points` is summed to support any legacy logs that already contain a value.)

`GET /api/stats` returns `chartData`, a 7-day series of `{ date, score }` entries where `score` is the cumulative aura at the end of each local day, reconstructed from real `completedAt` / `missedAt` / `createdAt` timestamps and extra-work entries; `chartData[6].score` equals the current `auraScore`. `date` is local `YYYY-MM-DD`. The 7-day window and day boundaries are computed in local time and are DST-safe. Data recorded before this instrumentation existed (without per-event timestamps) is placed on the best-available day and counted in the current total.

---

## Tech stack

- **Frontend:** Next.js 16 (App Router), React 19, Tailwind CSS v4, framer-motion, recharts, canvas-confetti, lucide-react
- **Backend:** Next.js Route Handlers (Node runtime)
- **Database:** **MongoDB (mongoose)** _or_ **local JSON file storage** (see below)
- **Auth:** JWT, HTTP-only cookie, salted scrypt password hashing (no third-party auth service)

---

## Requirements

- Node.js 20.19+ (20.x), 22.13+ (22.x), or 24+; install with `npm install`
- Either **MongoDB** (set `MONGODB_URI`) **or** nothing (local file storage is used)

---

## Environment variables

Copy `.env.example` to `.env`. Nothing here has a hardcoded/insecure fallback.

| Variable | Required | Description |
| --- | --- | --- |
| `JWT_SECRET` | **Yes** | Non-empty string required for JWT signing and verification. The secret helper throws if it is unset; there is no fallback. |
| `MONGODB_URI` | No | MongoDB connection string. **If unset, local JSON file storage is used.** |
| `NAURA_DATA_DIR` | No | Directory for local file storage when `MONGODB_URI` is unset. Default: `./data` relative to the process working directory (normally the project root). |

Generate a secret:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

The checked-in `.env.example` contains a placeholder MongoDB URI for readability. If you copy it unchanged, `MONGODB_URI` is non-empty and the app will try MongoDB instead of local JSON storage. For local file mode, remove the line or set `MONGODB_URI=""`; for MongoDB mode, replace it with a real connection string.

`.env` is `.gitignore`d and is never committed. `.env.example` contains placeholders only.

---

## Data layer

Selected once per request by whether `MONGODB_URI` is a non-empty string.

**MongoDB mode** (`MONGODB_URI` set): mongoose models `User`, `Task`, `ExtraLog` (`src/models/`). A single cached connection is reused. (`_id` is a Mongo `ObjectId`; the app works with its string form.)

**Local file mode** (`MONGODB_URI` unset): each collection is a JSON array at `<DATA_DIR>/<collection>.json` — `users.json`, `tasks.json`, `extraLogs.json`. Missing files are treated as empty and created on first write; reads tolerate empty/corrupt files; writes are **atomic** (write temp + rename); ids are `crypto.randomUUID()`. The project ships empty `data/*.json`. Local mode is fully functional and needs no database.

---

## Authentication

- **No username/email.** A user's **password is their account**. There is no separate login name.
- `POST /api/auth/unlock` with `{ action: "register", password }` creates a user; with `{ action: "login", password }` (or any other `action`) it logs in. Registering an already-taken password → `400`; logging in with an unknown password → `401`. `password` is required, must be a string, ≤ 200 chars.
- `POST /api/auth/check` `{ password }` → `{ exists }`. `exists=true` means that exact password already belongs to an account. (Because password = identity, this confirms a password is registered; it does not reveal anything else.)
- **Password storage:** new accounts store a salted **scrypt** hash `scrypt$<saltHex>$<keyHex>` (Node `crypto`, 16-byte salt, 64-byte key). Plaintext is never stored for new accounts. Verification is constant-time. **Legacy plaintext records** (created before hashing existed) still verify; the app attempts to re-hash them in place after a successful login, but a re-hash storage failure does not block that login.
- On success the server sets **`naura_auth`**: HTTP-only JWT (HS256, `{ userId }`, `expiresIn: 7d`, `maxAge` 1 week, `path=/`, `sameSite=lax`, `secure` when `NODE_ENV=production`).
- **`POST /api/auth/logout`** clears the cookie; it is callable regardless of current cookie validity.
- **Request proxy** (`src/proxy.ts`, matcher `/dashboard/:path*` + `/api/:path*`): verifies the JWT. Unauthenticated `/dashboard/*` → redirect `/`; unauthenticated `/api/*` → `401`. **Public (no auth):** `/`, `/locked`, `/api/auth/unlock`, `/api/auth/check`, `/api/auth/logout`.
- Every protected route **also** re-verifies the JWT itself (`getUserId()`), checks auth **before** touching the database, and scopes queries by `userId`. A missing/invalid token → `401`.

---

## API reference

Unless noted, routes require a valid `naura_auth` cookie. All bodies are JSON; malformed JSON → `400`. Unexpected server errors → `500`. Routes are `force-dynamic` (never prerendered). `POST /api/tasks` and `POST /api/extra-work` return `201` on creation.

| Method | Route | Body | Success |
| --- | --- | --- | --- |
| POST | `/api/auth/unlock` | `{ action, password }` | `{ success: true, userId }` + sets cookie |
| POST | `/api/auth/check` | `{ password }` | `{ exists }` (public) |
| POST | `/api/auth/logout` | — | `{ success: true }` + clears cookie (public) |
| GET | `/api/tasks` | — | `Task[]` (newest first) |
| POST | `/api/tasks` | `{ title, description?, dueDate? }` | `201 Task` |
| PATCH | `/api/tasks/[id]` | `{ status: "pending"\|"completed"\|"missed" }` | `Task` (`404` if not found / not yours) |
| POST | `/api/tasks/check-overdue` | — | `{ updatedCount }` |
| POST | `/api/extra-work` | `{ description }` | `201 ExtraLog` |
| GET | `/api/score` | — | `{ auraScore }` |
| GET | `/api/stats` | — | `{ completedCount, missedCount, extraCount, chartData }` |

**Validation:** `title` required non-empty string, trimmed, ≤ 500 chars; `description` optional string ≤ 5000; `dueDate` (on `POST /api/tasks` only) optional but must be a parseable date (stored as ISO UTC; `null`/`""`/omitted → no due date); `status` must be one of the three values; extra-work `description` required non-empty, trimmed, ≤ 5000. `points` is not accepted. Invalid input → `400`. Unknown route task id → `404`. `PATCH /api/tasks/[id]` updates **only** `status` (not `title`/`description`/`dueDate`); a `PATCH` whose `status` equals the current status returns the task unchanged. Extra/unknown fields are ignored; only the listed fields are read (no mass assignment).

**`Task` shape:** `{ _id, userId, title, description?, dueDate?, status, createdAt, completedAt?, missedAt? }`. `dueDate`/`completedAt`/`missedAt` are ISO strings or `null`. **`ExtraLog` shape:** `{ _id, userId, description, points, createdAt }`. Timestamps are ISO-8601 UTC.

---

## Pages

- `/` — landing + auth (Returning User / New User; live "password taken" check for new users; password confirmation; inline errors).
- `/dashboard` — protected; current aura; add task; task list with statuses; check-overdue; unexpected wins; completed/missed stats; 7-day chart; real day-over-day change; logout.
- `/locked` — static "Access Denied" page (nothing currently redirects here; unauthenticated users are sent to `/`).

---

## Local development

```bash
npm install
cp .env.example .env        # then set JWT_SECRET; optionally MONGODB_URI
npm run dev                 # http://localhost:3000
```

## Build & run

```bash
npm run build
npm run start               # http://localhost:3000
```

## Quality checks

The repository does not define a test script in `package.json`.

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # eslint .  (eslint-config-next + eslint 9)
npm run build       # next build
```

## Optional MongoDB connectivity checks

Standalone scripts; read `MONGODB_URI` from `.env`; **no hardcoded secrets**.

```bash
node test-db.cjs            # mongoose connect test
node test-dns.cjs           # SRV/DNS resolution test; set FORCE_GOOGLE_DNS=1 to try Google DNS
```

---

## Pushing to GitHub

This project is safe to push: `.env` is `.gitignore`d, `node_modules`/`.next` are `.gitignore`d, no credentials are hardcoded, and `data/*.json` ship empty. After verifying `git status`, add a remote and push:

```bash
git remote add origin <YOUR_GITHUB_REMOTE_URL>
git push -u origin main
```

> `JWT_SECRET` must be configured in the hosting environment (and `MONGODB_URI` if using MongoDB); it is intentionally not committed.
