import { randomUUID, timingSafeEqual, createHash } from "node:crypto";
import bcrypt from "bcryptjs";
import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import type { Me, Person, TeamUser } from "@/lib/types";
import type { Store, UserDoc } from "./db";
import { ApiError, bad } from "./errors";

const COOKIE = "dw_session";
const DAYS = 30;
const PERSON_COLORS = 8;

const secret = () => new TextEncoder().encode(process.env.SESSION_SECRET);
export const newId = () => randomUUID().replace(/-/g, "").slice(0, 16);
export const hashPassword = (password: string) => bcrypt.hash(password, 10);

export async function startSession(user: UserDoc, secure: boolean) {
  const token = await new SignJWT({ v: user.sessionVersion })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(user._id)
    .setIssuedAt()
    .setExpirationTime(`${DAYS}d`)
    .sign(secret());
  (await cookies()).set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: DAYS * 24 * 60 * 60,
  });
}

export async function endSession() {
  (await cookies()).delete(COOKIE);
}

export async function currentUser(store: Store): Promise<UserDoc | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  let id: string | undefined;
  let version: unknown;
  try {
    const { payload } = await jwtVerify(token, secret(), { algorithms: ["HS256"] });
    id = payload.sub;
    version = payload.v;
  } catch {
    return null;
  }
  const user = id ? await store.users.findOne({ _id: id, active: true }) : null;
  return user && user.sessionVersion === version ? user : null;
}

export function cleanUsername(value: string): string {
  const username = value.trim().toLowerCase();
  if (!/^[a-z0-9._-]{3,30}$/.test(username))
    throw bad("Username must be 3 to 30 characters: a-z, 0-9, dot, dash or underscore.");
  return username;
}

export function checkPassword(password: string): string {
  if (password.length < 8) throw bad("Password must be at least 8 characters.");
  if (Buffer.byteLength(password) > 72) throw bad("Password is too long. Choose a shorter one.");
  return password;
}

export async function createUser(
  store: Store,
  input: Pick<UserDoc, "username" | "name" | "role" | "tempPassword"> & { password: string },
): Promise<UserDoc> {
  const user: UserDoc = {
    _id: newId(),
    username: cleanUsername(input.username),
    name: input.name,
    passHash: await hashPassword(checkPassword(input.password)),
    role: input.role,
    color: (await store.users.countDocuments()) % PERSON_COLORS,
    active: true,
    sessionVersion: 1,
    tempPassword: input.tempPassword,
    createdAt: new Date(),
    lastSeenAt: null,
  };
  try {
    await store.users.insertOne(user);
  } catch (err) {
    if ((err as { code?: number }).code === 11000)
      throw new ApiError(409, "taken", `"${user.username}" is already taken. Choose another username.`);
    throw err;
  }
  return user;
}

const sha = (s: string) => createHash("sha256").update(s).digest();
const same = (a: string, b: string) => timingSafeEqual(sha(a), sha(b));

/** Pehli baar: jab koi admin nahi hai, tab env wale ADMIN_USERNAME / ADMIN_PASSWORD se admin banta hai. */
async function firstAdmin(store: Store, username: string, password: string) {
  const { ADMIN_USERNAME, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_USERNAME || !ADMIN_PASSWORD) return null;
  if (username !== ADMIN_USERNAME.trim().toLowerCase() || !same(password, ADMIN_PASSWORD)) return null;
  if (await store.users.findOne({ role: "admin" })) return null;
  return createUser(store, { username, name: "Admin", role: "admin", password, tempPassword: false });
}

// Galat username par bhi utna hi time lage, isliye ek nakli hash.
const DUMMY = "$2b$10$8/UpQJ4idvWKUPD1nv7p5O3edkthdPo3eCmrvKX2NmhW./CiiF2yi";

export async function login(store: Store, rawUsername: string, password: string, ip: string) {
  const username = rawUsername.trim().toLowerCase();
  const keys = [
    { key: `${ip}|${username}`, max: 8 },
    { key: ip, max: 40 },
  ];
  const tries = await store.loginTries.find({ _id: { $in: keys.map((k) => k.key) } }).toArray();
  if (keys.some((k) => (tries.find((t) => t._id === k.key)?.count ?? 0) >= k.max))
    throw new ApiError(429, "slow-down", "Too many wrong passwords. Try again in 15 minutes.");

  const found = await store.users.findOne({ username });
  const ok = await bcrypt.compare(password, found?.passHash ?? DUMMY);
  const user = found && ok ? found : await firstAdmin(store, username, password);

  if (!user) {
    await Promise.all(
      keys.map((k) =>
        store.loginTries.updateOne(
          { _id: k.key },
          { $inc: { count: 1 }, $set: { at: new Date() } },
          { upsert: true },
        ),
      ),
    );
    throw new ApiError(401, "wrong-login", "Wrong username or password.");
  }
  if (!user.active)
    throw new ApiError(403, "disabled", "This account is disabled. Ask your admin to enable it.");
  await store.loginTries.deleteOne({ _id: keys[0].key });
  return user;
}

export const toPerson = (u: UserDoc): Person => ({ id: u._id, name: u.name, color: u.color });
export const toMe = (u: UserDoc): Me => ({
  ...toPerson(u),
  username: u.username,
  role: u.role,
  tempPassword: u.tempPassword,
});
export const toTeamUser = (u: UserDoc): TeamUser => ({
  ...toPerson(u),
  username: u.username,
  role: u.role,
  active: u.active,
  createdAt: u.createdAt.toISOString(),
  lastSeenAt: u.lastSeenAt?.toISOString() ?? null,
});
