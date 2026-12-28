import type { Block, ChangeType, Cover, NoteKind, Reply, Status } from "@/lib/types";
import { CHANGE, COVERS, NOTE_KIND, STATUS } from "@/lib/labels";
import { oneOf, text, whole } from "./api";
import { newId } from "./auth";
import type { ChangeDoc, EpisodeDoc, NoteDoc, Store, StoryDoc, UserDoc } from "./db";
import { MAX_EPISODE_CHARS, MAX_PARAS, stats } from "./episodes";
import { bad, notFound } from "./errors";

/*
  Backup file se aaya har field yahin jaancha jata hai. File kisi ne haath se badli ho sakti hai,
  isliye browser ki jaanch par bharosa nahi.
*/
const MAX_ROWS = 1000;
/** "replace" wale badlav me poora episode hota hai, paragraphs ke beech do nayi line ke saath. */
const MAX_CHANGE_CHARS = MAX_EPISODE_CHARS + MAX_PARAS * 2;

type Row = Record<string, unknown>;

export function rows(value: unknown, label: string, max = MAX_ROWS): Row[] {
  if (!Array.isArray(value) || value.length > max) throw bad(`${label} list is not valid.`);
  if (value.some((v) => !v || typeof v !== "object" || Array.isArray(v))) throw bad(`${label} list is not valid.`);
  return value;
}

const ref = (value: unknown, label: string) => text(value, label, 64);
const refOrNull = (value: unknown, label: string) => (value === undefined || value === null ? null : ref(value, label));

/** Kahani ka text jaisa hai waisa hi rahe, isliye yahan trim nahi hota. */
function exact(value: unknown, label: string, max: number): string {
  if (typeof value !== "string") throw bad(`${label} is missing.`);
  if (value.length > max) throw bad(`${label} is too long (up to ${max} characters).`);
  return value;
}

function yesNo(value: unknown, label: string): boolean {
  if (typeof value !== "boolean") throw bad(`${label} is not valid.`);
  return value;
}

function date(value: unknown, label: string): Date {
  const out = new Date(typeof value === "string" && value.length <= 40 ? value : NaN);
  if (Number.isNaN(out.getTime())) throw bad(`${label} date is not valid.`);
  return out;
}

/** Purane backup me kuch fields nahi hote: tab `missing` lagta hai. Ho to sahi hona zaroori hai. */
const or = <T>(value: unknown, missing: T, read: (value: unknown) => T): T =>
  value === undefined || value === null ? missing : read(value);

/** Backup ke log is app ke kaun se log hain: pehle id se, phir username se. Jo na mile wo list me nahi aata. */
export async function matchPeople(store: Store, team: Row[]): Promise<Map<string, string>> {
  const people = team.map((p) => ({
    id: ref(p.id, "Member ID"),
    username: text(p.username, "Username", 60).toLowerCase(),
  }));
  const users = await store.users
    .find({ $or: [{ _id: { $in: people.map((p) => p.id) } }, { username: { $in: people.map((p) => p.username) } }] })
    .toArray();
  const ids = new Set(users.map((u) => u._id));
  const names = new Map(users.map((u) => [u.username, u._id]));
  return new Map(
    people.flatMap((p): [string, string][] => {
      const found = ids.has(p.id) ? p.id : names.get(p.username);
      return found ? [[p.id, found]] : [];
    }),
  );
}

/** Kuch hi logon wali kahani me agar koi na mile to wo sirf admin ko dikhti hai, poori team ko kabhi nahi. */
export function readStory(body: Row, people: Map<string, string>) {
  const everyone = yesNo(body.everyone, "Visibility");
  if (!Array.isArray(body.members)) throw bad("Member list is not valid.");
  const members = body.members.map((m) => people.get(ref(m, "Member ID"))).filter((m) => m !== undefined);
  return {
    title: text(body.title, "Story name", 60),
    tagline: text(body.tagline ?? "", "Tagline", 120, 0),
    cover: oneOf(body.cover, Object.keys(COVERS) as Cover[], "Cover color"),
    everyone,
    members: everyone ? [] : [...new Set(members)],
  };
}

/** Sirf wahi kahani jo isi admin ke import ne banayi aur jo abhi chalu nahi hui. Baaki kisi me kuch nahi likha jata. */
export async function findImport(store: Store, id: string, user: UserDoc): Promise<StoryDoc> {
  const story = await store.stories.findOne({ _id: id, active: false, importing: user._id });
  if (!story) throw notFound("This story is no longer being restored. Choose the backup file again.");
  return story;
}

/** Notes aur badlav sirf isi kahani ke episodes par lag sakte hain. */
export async function checkOwner(store: Store, storyId: string, list: { episodeId: string }[]) {
  const wanted = [...new Set(list.map((r) => r.episodeId))];
  const own = await store.episodes.distinct("_id", { _id: { $in: wanted }, storyId });
  if (own.length !== wanted.length) throw notFound("Some of these episodes are not in this story.");
}

function readBlock(b: Row): Block {
  const body = exact(b.text, "Paragraph text", MAX_EPISODE_CHARS);
  if (!body.trim()) throw bad("One of the paragraphs is empty.");
  return {
    id: ref(b.id, "Paragraph ID"),
    text: body,
    rev: whole(b.rev, "Paragraph version", 1, 1e9),
    ...(b.by !== undefined && { by: ref(b.by, "Author") }),
    ...(b.at !== undefined && { at: date(b.at, "Paragraph").toISOString() }),
  };
}

export function readEpisode(e: Row, storyId: string, user: UserDoc): EpisodeDoc {
  const blocks = rows(e.blocks, "Paragraph", MAX_PARAS).map(readBlock);
  if (!blocks.length) throw bad("The episode text is empty.");
  if (new Set(blocks.map((b) => b.id)).size !== blocks.length) throw bad("The same paragraph appears twice.");
  if (blocks.reduce((sum, b) => sum + b.text.length, 0) > MAX_EPISODE_CHARS)
    throw bad("This text is too long for one episode.");
  const now = new Date();
  return {
    _id: newId(),
    storyId,
    order: whole(e.order, "Episode number", 1, 9999),
    title: text(e.title ?? "", "Title", 120, 0),
    status: oneOf(e.status, Object.keys(STATUS) as Status[], "Status"),
    blocks,
    ...stats(blocks),
    rev: 1,
    notesRev: or(e.notesRev, 0, (v) => whole(v, "Note version", 0, 1e9)),
    active: true,
    createdAt: or(e.createdAt, now, (v) => date(v, "Episode")),
    updatedAt: or(e.updatedAt, now, (v) => date(v, "Episode")),
    updatedBy: or(e.updatedBy, user._id, (v) => ref(v, "Editor")),
  };
}

const readReply = (r: Row): Reply => ({
  id: ref(r.id, "Reply ID"),
  by: ref(r.by, "Author"),
  text: text(r.text, "Reply", 4000),
  at: date(r.at, "Reply").toISOString(),
});

export function readNote(n: Row): NoteDoc {
  return {
    _id: newId(),
    episodeId: ref(n.episodeId, "Episode"),
    blockId: ref(n.blockId, "Paragraph ID"),
    quote: exact(n.quote, "Quoted line", 2000),
    start: whole(n.start, "Note position", 0, MAX_EPISODE_CHARS),
    kind: oneOf(n.kind, Object.keys(NOTE_KIND) as NoteKind[], "Note type"),
    text: text(n.text, "Note", 4000),
    by: ref(n.by, "Author"),
    at: date(n.at, "Note"),
    edited: yesNo(n.edited, "Note"),
    resolved: yesNo(n.resolved, "Note"),
    resolvedBy: refOrNull(n.resolvedBy, "Resolver"),
    resolvedAt: or<Date | null>(n.resolvedAt, null, (v) => date(v, "Note")),
    replies: rows(n.replies, "Reply").map(readReply),
  };
}

export function readChange(c: Row): ChangeDoc {
  const type = oneOf(c.type, Object.keys(CHANGE) as ChangeType[], "Change type");
  const side = (value: unknown) =>
    type === "status"
      ? oneOf(value, Object.keys(STATUS) as Status[], "Status")
      : exact(value, "Change text", type === "title" || type === "copy" ? 120 : MAX_CHANGE_CHARS);
  const made = or<unknown[]>(c.made, [], (v) => {
    if (!Array.isArray(v) || v.length > MAX_PARAS) throw bad("The paragraphs in this change are not valid.");
    return v;
  });
  return {
    _id: newId(),
    episodeId: ref(c.episodeId, "Episode"),
    type,
    blockId: refOrNull(c.blockId, "Paragraph ID"),
    made: made.map((id) => ref(id, "Paragraph ID")),
    prev: refOrNull(c.prev, "Paragraph ID"),
    pos: or(c.pos, 0, (v) => whole(v, "Paragraph position", 0, MAX_PARAS)),
    before: side(c.before),
    after: side(c.after),
    by: ref(c.by, "Editor"),
    at: date(c.at, "Change"),
  };
}
