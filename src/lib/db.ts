import mongoose from "mongoose";
import dns from "dns";

/**
 * Global is used here to maintain a cached connection across hot reloads
 * in development. This prevents connections growing exponentially
 * during API Route usage.
 */
let cached = (global as any).mongoose;

if (!cached) {
  cached = (global as any).mongoose = { conn: null, promise: null };
}

const PUBLIC_DNS_SERVERS = ["8.8.8.8", "8.8.4.4", "1.1.1.1"];

/**
 * Connect to MongoDB. Returns `null` when `MONGODB_URI` is not configured
 * (the app falls back to local file storage in that case).
 *
 * Some environments ship a broken default DNS resolver (e.g. 127.0.0.1 with
 * nothing listening), which makes SRV resolution for `mongodb+srv://` URIs
 * fail with `querySrv ECONNREFUSED`. When that happens we retry using public
 * DNS servers so the app keeps working. In healthy environments the default
 * resolver is used first, preserving corporate/private DNS behaviour.
 */
async function dbConnect() {
  const MONGODB_URI = process.env.MONGODB_URI;

  if (!MONGODB_URI || MONGODB_URI.trim().length === 0) {
    return null;
  }

  if (cached.conn) {
    return cached.conn;
  }

  if (!cached.promise) {
    const opts = {
      bufferCommands: false,
    };

    cached.promise = (async () => {
      // First attempt: default resolver.
      try {
        return await mongoose.connect(MONGODB_URI, opts).then((m) => m);
      } catch (e: any) {
        const msg = String(e?.message ?? e);
        const isDnsFailure =
          /querySrv|ECONNREFUSED|ENOTFOUND|ETIMEDOUT|EAI_AGAIN/i.test(msg);
        if (!isDnsFailure) throw e;

        // Fallback: retry with public DNS servers.
        try {
          dns.setServers(PUBLIC_DNS_SERVERS);
        } catch {
          // ignore; mongoose.connect will surface the original error
        }
        return await mongoose.connect(MONGODB_URI, opts).then((m) => m);
      }
    })();
  }

  try {
    cached.conn = await cached.promise;
  } catch (e) {
    cached.promise = null;
    throw e;
  }

  return cached.conn;
}

export default dbConnect;