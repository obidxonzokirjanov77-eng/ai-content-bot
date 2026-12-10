import "server-only";
import { NextRequest, NextResponse } from "next/server";
import { ZodError, type ZodTypeAny, type output } from "zod";
import { getCurrentUser, hasFeature } from "./auth";
import { minPlanFor, type Feature } from "./plans";
import { getSettings } from "./settings";

export type ErrorCode =
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "VALIDATION"
  | "NOT_FOUND"
  | "QUOTA_EXCEEDED"
  | "FEATURE_LOCKED"
  | "AI_NOT_CONFIGURED"
  | "AI_ERROR"
  | "AI_RATE_LIMIT"
  | "RATE_LIMITED"
  | "SOURCE_NOT_CONFIGURED"
  | "SOURCE_ERROR"
  | "EMAIL_TAKEN"
  | "INVALID_CREDENTIALS"
  | "REGISTRATION_CLOSED"
  | "MAINTENANCE"
  | "PAYMENT_ERROR"
  | "CONFLICT"
  | "INTERNAL";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: ErrorCode,
    message?: string,
    public extra?: Record<string, unknown>,
  ) {
    super(message ?? code);
  }
}

export function ok<T>(data: T, init?: ResponseInit) {
  return NextResponse.json(data, init);
}

export function errorResponse(err: unknown) {
  if (err instanceof ApiError) {
    return NextResponse.json(
      { error: { code: err.code, message: err.message, ...(err.extra ?? {}) } },
      { status: err.status },
    );
  }
  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          code: "VALIDATION",
          message: err.issues.map((i) => `${i.path.join(".") || "body"}: ${i.message}`).join("; "),
          fields: err.issues.map((i) => i.path.join(".")),
        },
      },
      { status: 422 },
    );
  }
  console.error("[api] unhandled error", err);
  return NextResponse.json({ error: { code: "INTERNAL", message: "Internal server error" } }, { status: 500 });
}

type Ctx<P> = { params: Promise<P> };

/** Wraps a route handler with error handling and a same-origin check for mutations. */
export function route<P = Record<string, string>>(
  fn: (req: NextRequest, ctx: { params: P }) => Promise<Response>,
  opts: { skipOriginCheck?: boolean } = {},
) {
  return async (req: NextRequest, ctx: Ctx<P>) => {
    try {
      if (!opts.skipOriginCheck && !["GET", "HEAD", "OPTIONS"].includes(req.method)) assertSameOrigin(req);
      const params = ctx?.params ? await ctx.params : ({} as P);
      return await fn(req, { params });
    } catch (e) {
      return errorResponse(e);
    }
  };
}

function assertSameOrigin(req: NextRequest) {
  const origin = req.headers.get("origin");
  if (!origin) return; // non-browser clients (curl, server-to-server) don't send Origin
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    if (new URL(origin).host !== host) throw new ApiError(403, "FORBIDDEN", "Cross-origin request blocked");
  } catch (e) {
    if (e instanceof ApiError) throw e;
    throw new ApiError(403, "FORBIDDEN", "Invalid origin");
  }
}

export async function parseBody<S extends ZodTypeAny>(req: NextRequest, schema: S): Promise<output<S>> {
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    throw new ApiError(400, "VALIDATION", "Invalid JSON body");
  }
  return schema.parse(raw);
}

/** Requires a signed-in, active user. Also enforces maintenance mode for non-admins. */
export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) throw new ApiError(401, "UNAUTHORIZED", "Sign in required");
  if (user.role !== "ADMIN") {
    const s = await getSettings();
    if (s.maintenanceMode) throw new ApiError(503, "MAINTENANCE", "Platform is under maintenance");
  }
  return user;
}

export async function requireAdmin() {
  const user = await getCurrentUser();
  if (!user) throw new ApiError(401, "UNAUTHORIZED", "Sign in required");
  if (user.role !== "ADMIN") throw new ApiError(403, "FORBIDDEN", "Admin only");
  return user;
}

export function requireFeature(user: Awaited<ReturnType<typeof requireUser>>, feature: Feature) {
  if (!hasFeature(user, feature)) {
    throw new ApiError(403, "FEATURE_LOCKED", `This feature requires the ${minPlanFor(feature)} plan`, {
      feature,
      requiredPlan: minPlanFor(feature),
    });
  }
}

/* ───── simple in-memory rate limiter (per instance). Use Redis for multi-instance deployments. ───── */
const buckets = new Map<string, { count: number; reset: number }>();

export function rateLimit(req: NextRequest, key: string, limit: number, windowMs: number) {
  const ip = (req.headers.get("x-forwarded-for") ?? "").split(",")[0].trim() || req.headers.get("x-real-ip") || "local";
  const id = `${key}:${ip}`;
  const now = Date.now();
  const b = buckets.get(id);
  if (!b || b.reset < now) {
    buckets.set(id, { count: 1, reset: now + windowMs });
  } else {
    b.count++;
    if (b.count > limit) {
      throw new ApiError(429, "RATE_LIMITED", "Too many requests, try again later", {
        retryAfter: Math.ceil((b.reset - now) / 1000),
      });
    }
  }
  if (buckets.size > 10_000) for (const [k, v] of buckets) if (v.reset < now) buckets.delete(k);
}

export function pageParams(url: URL, defaultSize = 20) {
  const page = Math.max(1, Number(url.searchParams.get("page") ?? 1) || 1);
  const size = Math.min(100, Math.max(1, Number(url.searchParams.get("size") ?? defaultSize) || defaultSize));
  return { page, size, offset: (page - 1) * size };
}
