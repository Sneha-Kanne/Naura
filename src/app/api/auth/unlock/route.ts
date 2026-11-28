import { NextResponse } from "next/server";
import dbConnect from "@/src/lib/db";
import User from "@/src/models/User";
import jwt from "jsonwebtoken";
import { getJwtSecret } from "@/src/lib/auth";
import { getPasswordLookup, hashPassword, verifyPassword } from "@/src/lib/password";

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const action = body?.action;
    const password = body?.password;

    if (typeof password !== "string" || password.length < 1 || password.length > 128) {
      return NextResponse.json({ error: "Enter a password between 1 and 128 characters." }, { status: 400 });
    }
    if (action !== "register" && action !== "login") {
      return NextResponse.json({ error: "Invalid authentication action." }, { status: 400 });
    }
    if (action === "register" && password.length < 8) {
      return NextResponse.json({ error: "Use at least 8 characters for a new password." }, { status: 400 });
    }

    const secret = getJwtSecret();
    await dbConnect();
    const passwordLookup = getPasswordLookup(password);
    let user;

    if (action === "register") {
      const existingUser = await User.findOne({
        $or: [{ passwordLookup }, { password }]
      });
      if (existingUser) {
        return NextResponse.json({ error: "That passphrase is already associated with an account. Please sign in instead." }, { status: 409 });
      }
      user = await User.create({ password: hashPassword(password), passwordLookup });
    } else {
      user = await User.findOne({ passwordLookup }).select("+passwordLookup");
      if (!user) {
        // Upgrade legacy plaintext accounts after a successful sign-in.
        const legacyUser = await User.findOne({ password });
        if (legacyUser && verifyPassword(password, legacyUser.password)) {
          legacyUser.password = hashPassword(password);
          legacyUser.passwordLookup = passwordLookup;
          await legacyUser.save();
          user = legacyUser;
        }
      }

      if (!user) return NextResponse.json({ error: "Invalid password." }, { status: 401 });
    }

    const token = jwt.sign({ userId: user._id.toString() }, secret, { expiresIn: "7d" });
    const response = NextResponse.json({ success: true });
    response.cookies.set("naura_auth", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 60 * 60 * 24 * 7,
      path: "/",
    });
    return response;
  } catch (error) {
    console.error("Auth error:", error);
    return NextResponse.json({ error: "Authentication is temporarily unavailable. Check the server configuration." }, { status: 500 });
  }
}
