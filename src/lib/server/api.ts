import { NextResponse, type NextRequest } from "next/server";
import { currentUser } from "./auth";
import { getStore, type Store, type UserDoc } from "./db";
import { ApiError, bad, forbidden } from "./errors";

type Params = Record<string, string>;

export interface Ctx {
  req: NextRequest;
  store: Store;
  user: UserDoc;
  params: Params;
  body: Record<string, unknown>;
}

type Access = "admin" | "team" | "public";
type Handler = (ctx: Ctx) => Promise<unknown>;

/**
 * Har API route isi se guzarta hai: login check, admin check,
 * doosri website se aayi request rokna, aur errors ko ek jaisa bhejna.
 */
export function api(access: Access, handler: Handler) {
  return async (req: NextRequest, route: { params: Promise<Params> }) => {
    try {
      let body: Record<string, unknown> = {};
      if (req.method !== "GET") {
        const origin = req.headers.get("origin");
        const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
        if (origin && originHost(origin) !== host)
          throw new ApiError(403, "origin", "This request came from another website.");
        const raw = await req.text();
        if (raw) {
          try {
            body = JSON.parse(raw);
          } catch {
            throw bad("The data sent is not valid.");
          }
          if (!body || typeof body !== "object" || Array.isArray(body))
            throw bad("The data sent is not valid.");
        }
      }
      const store = await getStore();
      const user = access === "public" ? null : await currentUser(store);
      if (access !== "public" && !user)
        throw new ApiError(401, "login", "Your session has expired. Log in again.");
      if (access === "admin" && user!.role !== "admin") throw forbidden();

      const result = await handler({
        req,
        store,
        user: user as UserDoc,
        params: (await route.params) ?? {},
        body,
      });
      if (result instanceof Response) return result;
      return NextResponse.json(result ?? { ok: true }, { headers: { "Cache-Control": "no-store" } });
    } catch (err) {
      if (err instanceof ApiError)
        return NextResponse.json(
          { error: err.code, message: err.message, ...err.extra },
          { status: err.status, headers: { "Cache-Control": "no-store" } },
        );
      console.error(err);
      return NextResponse.json(
        { error: "server", message: "Something went wrong on the server. Try again in a while." },
        { status: 500 },
      );
    }
  };
}

function originHost(origin: string): string | null {
  try {
    return new URL(origin).host;
  } catch {
    return null; // "null" origin: sandbox ya file se aayi request
  }
}

/** Input hamesha string hi ho, object nahi (NoSQL injection se bachne ke liye). */
export function text(value: unknown, label: string, max: number, min = 1): string {
  if (typeof value !== "string") throw bad(`${label} is missing.`);
  const out = value.trim();
  if (out.length < min) throw bad(`${label} is empty.`);
  if (out.length > max) throw bad(`${label} is too long (up to ${max} characters).`);
  return out;
}

export function oneOf<T extends string>(value: unknown, allowed: readonly T[], label: string): T {
  if (typeof value !== "string" || !allowed.includes(value as T)) throw bad(`${label} is not valid.`);
  return value as T;
}

export function whole(value: unknown, label: string, min: number, max: number): number {
  if (typeof value !== "number" || !Number.isInteger(value) || value < min || value > max)
    throw bad(`${label} must be a number from ${min} to ${max}.`);
  return value;
}
