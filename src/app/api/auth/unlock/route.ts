import { NextResponse } from "next/server";
import jwt from "jsonwebtoken";
import { getJwtSecretString } from "@/src/lib/jwtSecret";
import {
  createUser,
  findUserByPassword,
  userWithPasswordExists,
} from "@/src/lib/store";
import { hashPassword } from "@/src/lib/passwords";

const MAX_PASSWORD_LENGTH = 200;

export async function POST(request: Request) {
  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
    }

    const { action, password } = (body ?? {}) as { action?: unknown; password?: unknown };

    if (!password || typeof password !== "string") {
      return NextResponse.json({ error: "Password is required" }, { status: 400 });
    }
    if (password.length > MAX_PASSWORD_LENGTH) {
      return NextResponse.json({ error: "Password is too long" }, { status: 400 });
    }

    let user;
    if (action === "register") {
      if (await userWithPasswordExists(password)) {
        return NextResponse.json(
          { error: "Password already in use. Please choose another or login." },
          { status: 400 }
        );
      }
      // Never store plaintext; persist a salted scrypt hash.
      user = await createUser(await hashPassword(password));
    } else {
      user = await findUserByPassword(password);
      if (!user) {
        return NextResponse.json({ error: "Invalid password." }, { status: 401 });
      }
    }

    const token = jwt.sign(
      { userId: user._id },
      getJwtSecretString(),
      { expiresIn: "7d" }
    );

    const response = NextResponse.json({ success: true, userId: user._id });

    // Set HTTP-only cookie with the JWT
    response.cookies.set("naura_auth", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7, // 1 week
      path: "/",
    });

    return response;
  } catch (error) {
    console.error("Auth error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

// Reads/writes persisted user data; never prerender at build time.
export const dynamic = "force-dynamic";

