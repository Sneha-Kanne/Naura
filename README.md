# Naura

Naura is a full-stack productivity application built around task management, deadlines, and an Aura score that rewards completed tasks and extra work.

## Features

- Create and manage personal tasks
- Track due dates and overdue tasks
- Earn or lose Aura points as task status changes
- Record extra productive work
- View task counts and a seven-day score history
- Password-based account access with HTTP-only session cookies

## Tech stack

- Next.js 14, React 18, TypeScript, Tailwind CSS
- Next.js route handlers
- MongoDB with Mongoose
- JWT authentication

## Setup

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env.local`.
3. Configure all required secrets:
   - `MONGODB_URI`: MongoDB connection string.
   - `JWT_SECRET`: a unique random value of at least 32 characters.
   - `PASSWORD_PEPPER`: a different unique random value of at least 32 characters.
4. Start the development server with `npm run dev`.

Generate secrets using a secure password manager or a cryptographically secure random generator. Never commit real environment values.

## Existing account migration

New passwords are stored using scrypt-derived hashes. Existing accounts with legacy plaintext password records are upgraded automatically after their first successful login. Keep the same `PASSWORD_PEPPER` permanently; changing it will prevent users with hashed passwords from signing in.

The database and both secrets are required for authentication. The application intentionally fails closed when required configuration is missing.

## Verification

Run `npm run build` before deployment. GitHub Actions also runs the production build for pushes to the maintenance branch and pull requests.
