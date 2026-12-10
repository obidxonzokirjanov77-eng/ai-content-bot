/**
 * JWT session helpers (no DB access).
 */
import { createHmac } from "node:crypto";
import { jwtVerify, SignJWT } from "jose";

export const SESSION_MAX_AGE = 60 * 60 * 24 * 7; // 7 days; the Mini App re-authenticates on every launch

export type SessionPayload = { sub: string; v: number; role: "USER" | "ADMIN" };

/**
 * AUTH_SECRET if set; otherwise derived from the bot token. Deriving adds no risk: whoever holds the bot token
 * can already sign Telegram initData, which is how sessions are issued.
 */
function secretKey() {
  const s = process.env.AUTH_SECRET;
  if (s && s.length >= 32) return new TextEncoder().encode(s);
  const bot = process.env.TELEGRAM_BOT_TOKEN;
  if (bot) return new Uint8Array(createHmac("sha256", bot).update("aic-session").digest());
  throw new Error("Set TELEGRAM_BOT_TOKEN (or AUTH_SECRET with at least 32 characters)");
}

export async function signSession(p: SessionPayload): Promise<string> {
  return new SignJWT({ v: p.v, role: p.role })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(p.sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_MAX_AGE}s`)
    .sign(secretKey());
}

export async function verifySession(token: string | undefined | null): Promise<SessionPayload | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    if (typeof payload.sub !== "string") return null;
    return {
      sub: payload.sub,
      v: typeof payload.v === "number" ? payload.v : 0,
      role: payload.role === "ADMIN" ? "ADMIN" : "USER",
    };
  } catch {
    return null;
  }
}
