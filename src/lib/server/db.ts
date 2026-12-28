import { MongoClient, type Db } from "mongodb";
import type { Block, ChangeType, Cover, NoteKind, Reply, Role, Status } from "@/lib/types";
import { ApiError } from "./errors";

export interface UserDoc {
  _id: string;
  username: string;
  name: string;
  passHash: string;
  role: Role;
  color: number;
  active: boolean;
  /** Badalte hi is user ke sare purane login band ho jate hain. */
  sessionVersion: number;
  tempPassword: boolean;
  createdAt: Date;
  lastSeenAt: Date | null;
}

export interface StoryDoc {
  _id: string;
  title: string;
  tagline: string;
  cover: Cover;
  /** true: poori team dekh sakti hai. false: sirf members (aur admin hamesha). */
  everyone: boolean;
  members: string[];
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
  /** Backup se aa rahi, abhi adhoori kahani: kaun sa admin la raha hai. Poori hote hi ye hat jata hai. */
  importing?: string;
}

export interface EpisodeDoc {
  _id: string;
  storyId: string;
  order: number;
  title: string;
  status: Status;
  blocks: Block[];
  hook: string;
  words: number;
  paras: number;
  rev: number;
  notesRev: number;
  active: boolean;
  createdAt: Date;
  updatedAt: Date;
  updatedBy: string;
}

export interface NoteDoc {
  _id: string;
  episodeId: string;
  blockId: string;
  quote: string;
  start: number;
  kind: NoteKind;
  text: string;
  by: string;
  at: Date;
  edited: boolean;
  resolved: boolean;
  resolvedBy: string | null;
  resolvedAt: Date | null;
  replies: Reply[];
}

export interface ChangeDoc {
  _id: string;
  episodeId: string;
  type: ChangeType;
  blockId: string | null;
  /** Is badlav se bane naye paragraphs. */
  made: string[];
  /** Paragraph kiske baad tha aur kitne number par tha (wapas usi jagah lane ke liye). */
  prev: string | null;
  pos: number;
  before: string;
  after: string;
  by: string;
  at: Date;
}

export interface PresenceDoc {
  _id: string;
  episodeId: string;
  blockId: string | null;
  editing: boolean;
  at: Date;
}

export interface ProgressDoc {
  _id: string;
  userId: string;
  episodeId: string;
  blockId: string | null;
  pct: number;
  at: Date;
}

export interface LoginTryDoc {
  _id: string;
  count: number;
  at: Date;
}

export function collections(db: Db) {
  return {
    users: db.collection<UserDoc>("users"),
    stories: db.collection<StoryDoc>("stories"),
    episodes: db.collection<EpisodeDoc>("episodes"),
    notes: db.collection<NoteDoc>("notes"),
    changes: db.collection<ChangeDoc>("changes"),
    presence: db.collection<PresenceDoc>("presence"),
    progress: db.collection<ProgressDoc>("progress"),
    loginTries: db.collection<LoginTryDoc>("loginTries"),
  };
}

export type Store = ReturnType<typeof collections>;

/**
 * Pehle wale version me ek hi kahani hoti thi. Uske episodes ko ek kahani ke andar rakh deta hai.
 * Dobara chale to kuch nahi badalta.
 */
async function upgrade(db: Db, store: Store) {
  const orphan = await store.episodes.findOne({ storyId: { $exists: false } }, { projection: { _id: 1 } });
  if (orphan) {
    const old = await db.collection<{ _id: string; title?: string; tagline?: string }>("settings").findOne({ _id: "story" });
    const now = new Date();
    await store.stories.updateOne(
      { _id: "first" },
      {
        $setOnInsert: {
          title: old?.title ?? "दीवानगी",
          tagline: old?.tagline ?? "Pratha & Reyansh Ki Love Story",
          cover: "haldi",
          everyone: true,
          members: [],
          active: true,
          createdAt: now,
          updatedAt: now,
        },
      },
      { upsert: true },
    );
  }
  // Purana rule: episode number poore app me ek hi baar. Naya: har kahani ka apna number.
  await store.episodes.dropIndex("order_1").catch(() => {});
  if (orphan) await store.episodes.updateMany({ storyId: { $exists: false } }, { $set: { storyId: "first" } });
}

async function connect(): Promise<Store> {
  const client = new MongoClient(process.env.MONGODB_URI!, {
    maxPoolSize: 5,
    maxIdleTimeMS: 60_000,
    serverSelectionTimeoutMS: 8000,
  });
  await client.connect();
  const db = client.db(process.env.MONGODB_DB || "deewangi");
  const store = collections(db);
  await upgrade(db, store);
  await Promise.all([
    store.users.createIndex({ username: 1 }, { unique: true }),
    store.episodes.createIndex(
      { storyId: 1, order: 1 },
      { unique: true, partialFilterExpression: { active: true } },
    ),
    store.notes.createIndex({ episodeId: 1, resolved: 1 }),
    store.changes.createIndex({ episodeId: 1, at: -1 }),
    store.changes.createIndex({ at: -1 }),
    store.presence.createIndex({ at: 1 }, { expireAfterSeconds: 120 }),
    store.presence.createIndex({ episodeId: 1 }),
    store.progress.createIndex({ userId: 1 }),
    store.loginTries.createIndex({ at: 1 }, { expireAfterSeconds: 900 }),
  ]);
  return store;
}

const cache = globalThis as unknown as { __store?: Promise<Store> };

export function missingEnv(): string[] {
  const missing = ["MONGODB_URI", "SESSION_SECRET"].filter((k) => !process.env[k]);
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.length < 32)
    missing.push("SESSION_SECRET (at least 32 characters)");
  return missing;
}

export async function getStore(): Promise<Store> {
  const missing = missingEnv();
  if (missing.length)
    throw new ApiError(503, "setup", "The app setup is incomplete. These values are not set yet: " + missing.join(", "));
  cache.__store ??= connect();
  try {
    return await cache.__store;
  } catch (err) {
    cache.__store = undefined;
    console.error("MongoDB connection failed:", err);
    throw new ApiError(
      503,
      "database",
      "Could not connect to the database. Check MONGODB_URI and Network Access in Atlas.",
    );
  }
}
