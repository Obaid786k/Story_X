import { call, Failure } from "@/lib/client";
import type { Block, Change, Cover, Note, Status } from "@/lib/types";

/** Vercel 4.5 MB se badi request nahi leta. Isliye har request 4 MB se chhoti rakhte hain. */
const MAX_BYTES = 3_800_000;
const MAX_ROWS = 500;
const MAX_FILE = 300 * 1024 * 1024;

interface BackupStory {
  id: string;
  title: string;
  tagline: string;
  cover: Cover;
  everyone: boolean;
  members: string[];
  active: boolean;
}
interface BackupEpisode {
  id: string;
  storyId: string;
  order: number;
  title: string;
  status: Status;
  deleted: boolean;
  blocks: Block[];
  createdAt?: string;
  updatedAt?: string;
  updatedBy?: string;
  notesRev?: number;
}
type BackupNote = Note & { resolvedAt?: string | null };
type BackupChange = Change & { made?: string[]; prev?: string | null; pos?: number };

/** File ki ek kahani, uske episodes, notes aur itihaas ke saath. Hataye hue episodes sirf gine jate hain. */
export interface BackupItem {
  story: BackupStory;
  episodes: BackupEpisode[];
  notes: BackupNote[];
  changes: BackupChange[];
  deleted: number;
}
export interface Backup {
  /** "28/12/2026" */
  date: string;
  /** version 2 se pehle ka backup: itihaas wapas lagane layak nahi hota. */
  old: boolean;
  team: { id: string; username: string }[];
  items: BackupItem[];
}

const isRow = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const has = (list: unknown, ...keys: string[]) =>
  Array.isArray(list) && list.every((v) => isRow(v) && keys.every((k) => typeof v[k] === "string"));

/** File padhkar jaanchta hai. Galat file par saaf wajah ke saath Error; tab tak server ko kuch nahi jata. */
export async function readBackup(file: File): Promise<Backup> {
  if (file.size > MAX_FILE) throw new Error("This file is too large (the limit is 300 MB).");
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error("This file is damaged or incomplete. Choose another backup file, or download it again.");
  }
  if (
    !isRow(data) ||
    typeof data.madeAt !== "string" ||
    Number.isNaN(Date.parse(data.madeAt)) ||
    !has(data.stories, "id", "title") ||
    !has(data.team, "id", "username") ||
    !has(data.episodes, "id", "storyId") ||
    !has(data.notes, "id", "episodeId") ||
    !has(data.changes, "id", "episodeId")
  )
    throw new Error("This is not a backup from this app. Choose a .json file whose name starts with “backup-”.");
  if (data.version !== undefined && data.version !== 2)
    throw new Error("This backup is from a different version of the app, so it cannot be opened here.");
  const stories = data.stories as BackupStory[];
  if (!stories.length) throw new Error("This backup has no stories.");

  const items = new Map<string, BackupItem>(
    stories.map((story) => [story.id, { story, episodes: [], notes: [], changes: [], deleted: 0 }]),
  );
  const home = new Map<string, BackupItem>();
  for (const e of data.episodes as BackupEpisode[]) {
    const item = items.get(e.storyId);
    if (!item) continue;
    if (e.deleted) item.deleted++;
    else {
      item.episodes.push(e);
      home.set(e.id, item);
    }
  }
  for (const n of data.notes as BackupNote[]) home.get(n.episodeId)?.notes.push(n);
  for (const c of data.changes as BackupChange[]) home.get(c.episodeId)?.changes.push(c);
  return {
    date: new Date(data.madeAt).toLocaleDateString("en-GB"),
    old: data.version === undefined,
    team: data.team as Backup["team"],
    items: [...items.values()],
  };
}

const bytes = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length;

/** Chhote-chhote hisse. Jo akela hi ek request se bada ho wo chhoot jata hai, aur gina jata hai. */
function batches<T>(rows: T[]): { parts: T[][]; skipped: number } {
  const parts: T[][] = [];
  let size = Infinity;
  let skipped = 0;
  for (const row of rows) {
    const mine = bytes(row) + 1;
    if (mine > MAX_BYTES) {
      skipped++;
      continue;
    }
    if (size + mine > MAX_BYTES || parts[parts.length - 1].length >= MAX_ROWS) {
      parts.push([]);
      size = 0;
    }
    parts[parts.length - 1].push(row);
    size += mine;
  }
  return { parts, skipped };
}

export interface Restored {
  id: string;
  title: string;
  episodes: number;
  notes: number;
  changes: number;
  /** Jo nahi aaya. */
  deleted: number;
  bigNotes: number;
  bigChanges: number;
  /** Purana backup tha, isliye itihaas nahi aaya. */
  old: boolean;
  /** Kuch logon wali kahani thi aur unme se koi nahi mila. */
  adminOnly: boolean;
}

/** Ek kahani ko nayi kahani ki tarah wapas lana. Beech me kuch ruk jaye to wo kahani kisi ko nahi dikhti. */
export async function bringBack(
  backup: Backup,
  item: BackupItem,
  title: string,
  onStep: (done: number, total: number) => void,
): Promise<Restored> {
  const { story, episodes, deleted } = item;
  const big = episodes.find((e) => bytes(e) > MAX_BYTES);
  if (big) throw new Failure(0, "too-big", `Episode ${big.order} is too large to send in one go.`, {});
  const notes = batches(item.notes);
  const changes = batches(backup.old ? [] : item.changes);
  const total = episodes.length + notes.parts.length + changes.parts.length + 1;
  let done = 0;
  const step = () => onStep(++done, total);
  onStep(0, total);

  const { id, people, adminOnly } = await call<{ id: string; people: Record<string, string>; adminOnly: boolean }>(
    "/api/import",
    "POST",
    {
      title,
      tagline: story.tagline,
      cover: story.cover,
      everyone: story.everyone,
      members: story.members,
      team: backup.team.map((p) => ({ id: p.id, username: p.username })),
    },
  );
  const known = new Map(Object.entries(people));
  const who = <T,>(old: T) => (typeof old === "string" ? (known.get(old) ?? old) : old);
  const url = `/api/import/${id}`;

  const newIds = new Map<string, string>();
  for (const e of episodes) {
    const made = await call<{ id: string }>(`${url}/episodes`, "POST", {
      order: e.order,
      title: e.title,
      status: e.status,
      blocks: e.blocks?.map((b) => ({ ...b, by: who(b.by) })),
      createdAt: e.createdAt,
      updatedAt: e.updatedAt,
      updatedBy: who(e.updatedBy),
      notesRev: e.notesRev,
    });
    newIds.set(e.id, made.id);
    step();
  }
  for (const part of notes.parts) {
    await call(`${url}/notes`, "POST", {
      rows: part.map((n) => ({
        ...n,
        episodeId: newIds.get(n.episodeId),
        by: who(n.by),
        resolvedBy: who(n.resolvedBy),
        replies: n.replies?.map((r) => ({ ...r, by: who(r.by) })),
      })),
    });
    step();
  }
  for (const part of changes.parts) {
    await call(`${url}/changes`, "POST", {
      rows: part.map((c) => ({ ...c, episodeId: newIds.get(c.episodeId), by: who(c.by) })),
    });
    step();
  }
  const count = {
    episodes: episodes.length,
    notes: item.notes.length - notes.skipped,
    changes: changes.parts.reduce((sum, p) => sum + p.length, 0),
  };
  await call(url, "PATCH", count);
  step();
  return { id, title, ...count, deleted, bigNotes: notes.skipped, bigChanges: changes.skipped, old: backup.old, adminOnly };
}
