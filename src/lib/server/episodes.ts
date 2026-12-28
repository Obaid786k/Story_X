import type { Filter } from "mongodb";
import type { Block, Change, Episode, EpisodeMeta, Note, Progress } from "@/lib/types";
import { isLocked, newNumbers } from "@/lib/labels";
import { countWords, hookLine, splitParas } from "@/lib/text";
import { newId } from "./auth";
import type { ChangeDoc, EpisodeDoc, NoteDoc, ProgressDoc, Store, UserDoc } from "./db";
import { ApiError, bad, notFound } from "./errors";
import { mayOpen } from "./stories";

export const MAX_EPISODE_CHARS = 600_000;
export const MAX_PARAS = 5000;

export const toProgress = (p?: ProgressDoc | null): Progress | null =>
  p ? { blockId: p.blockId, pct: p.pct, at: p.at.toISOString() } : null;

export function toMeta(e: Omit<EpisodeDoc, "blocks">, openNotes: number, progress: Progress | null): EpisodeMeta {
  return {
    id: e._id,
    storyId: e.storyId,
    order: e.order,
    title: e.title,
    status: e.status,
    hook: e.hook,
    words: e.words,
    paras: e.paras,
    rev: e.rev,
    notesRev: e.notesRev,
    updatedAt: e.updatedAt.toISOString(),
    updatedBy: e.updatedBy,
    openNotes,
    progress,
  };
}

export function toEpisode(e: EpisodeDoc, progress: Progress | null): Episode {
  const { openNotes: _unused, ...meta } = toMeta(e, 0, progress);
  return { ...meta, blocks: e.blocks };
}

export const toNote = (n: NoteDoc): Note => ({
  id: n._id,
  episodeId: n.episodeId,
  blockId: n.blockId,
  quote: n.quote,
  start: n.start,
  kind: n.kind,
  text: n.text,
  by: n.by,
  at: n.at.toISOString(),
  edited: n.edited,
  resolved: n.resolved,
  resolvedBy: n.resolvedBy,
  replies: n.replies,
});

export const toChange = (c: ChangeDoc): Change => ({
  id: c._id,
  episodeId: c.episodeId,
  type: c.type,
  blockId: c.blockId,
  before: c.before,
  after: c.after,
  by: c.by,
  at: c.at.toISOString(),
});

const GONE = "Episode not found. It may have been removed, or you may not have access to it.";

export const locked = () =>
  new ApiError(423, "locked", "This episode is final. To change it, ask an admin to set its status back to Draft.");

/** Episode tabhi milta hai jab user us kahani ko dekh sakta ho. */
export async function findEpisode(store: Store, id: string, user: UserDoc): Promise<EpisodeDoc> {
  const episode = await store.episodes.findOne({ _id: id, active: true });
  if (!episode || !(await mayOpen(store, user, episode.storyId))) throw notFound(GONE);
  return episode;
}

/** Wahi check, bina poora text laye. */
export async function checkEpisode(store: Store, id: string, user: UserDoc): Promise<Omit<EpisodeDoc, "blocks">> {
  const episode = await store.episodes.findOne<Omit<EpisodeDoc, "blocks">>(
    { _id: id, active: true },
    { projection: { blocks: 0 } },
  );
  if (!episode || !(await mayOpen(store, user, episode.storyId))) throw notFound(GONE);
  return episode;
}

export const stats = (blocks: Block[]) => ({
  words: blocks.reduce((sum, b) => sum + countWords(b.text), 0),
  paras: blocks.length,
  hook: hookLine(blocks.map((b) => b.text)),
});

export const makeBlock = (text: string, by: string, id = newId()): Block => ({
  id,
  text,
  rev: 1,
  by,
  at: new Date().toISOString(),
});

export function parseContent(text: string): string[] {
  if (text.length > MAX_EPISODE_CHARS) throw bad("This text is too long for one episode.");
  const paras = splitParas(text);
  if (!paras.length) throw bad("The episode text is empty.");
  if (paras.length > MAX_PARAS) throw bad("There are too many paragraphs for one episode.");
  return paras;
}

export function newEpisode(storyId: string, order: number, title: string, paras: string[], by: string): EpisodeDoc {
  const blocks = paras.map((p) => makeBlock(p, by));
  const now = new Date();
  return {
    _id: newId(),
    storyId,
    order,
    title,
    status: "draft",
    blocks,
    ...stats(blocks),
    rev: 1,
    notesRev: 0,
    active: true,
    createdAt: now,
    updatedAt: now,
    updatedBy: by,
  };
}

/** Episode ki alag copy: text wahi, baaki sab naye episode jaisa. */
export function copyEpisode(e: EpisodeDoc, storyId: string, by: string): EpisodeDoc {
  const now = new Date();
  return {
    _id: newId(),
    storyId,
    order: e.order,
    title: e.title,
    status: "draft",
    blocks: e.blocks.map((b) => ({ ...b, rev: 1 })),
    hook: e.hook,
    words: e.words,
    paras: e.paras,
    rev: 1,
    notesRev: 0,
    active: true,
    createdAt: now,
    updatedAt: now,
    updatedBy: by,
  };
}

/**
 * Taiyar episodes ko kahani me jodta hai. Number wahan khali na ho to newNumbers() wala milta hai;
 * wahan pehle se rakhe episodes ko kabhi nahi chhedta.
 */
export async function addEpisodes(store: Store, storyId: string, episodes: EpisodeDoc[]) {
  let left = episodes;
  for (let attempt = 0; attempt < 8; attempt++) {
    const taken = await store.episodes.distinct("order", { storyId, active: true });
    const orders = newNumbers(left.map((e) => e.order), taken);
    if (orders.some((n) => n > 9999))
      throw bad("Episode numbers cannot go above 9999. Copy into a new story instead.");
    try {
      await store.episodes.insertMany(left.map((e, i) => ({ ...e, order: orders[i] })));
      return;
    } catch (err) {
      if ((err as { code?: number }).code !== 11000) throw err;
      // Isi beech kisi ne wahi number le liya: jo jud gaye unhe chhodkar baaki ke number dobara nikalo.
      const done = await store.episodes.distinct("_id", { _id: { $in: left.map((e) => e._id) } });
      left = left.filter((e) => !done.includes(e._id));
    }
  }
  throw new ApiError(409, "busy", "Several people are saving at the same time. Try again.");
}

/**
 * Do log ek saath save karein to kisi ka kaam na mite: hum tabhi likhte hain jab episode
 * waisa hi ho jaisa padha tha, warna naya padhkar dobara lagate hain.
 */
export async function changeBlocks(
  store: Store,
  id: string,
  user: UserDoc,
  change: (blocks: Block[], episode: EpisodeDoc) => Block[] | null,
): Promise<EpisodeDoc> {
  for (let attempt = 0; attempt < 8; attempt++) {
    const episode = await findEpisode(store, id, user);
    // Har koshish me taaza status dekhte hain: status badalne par rev bhi badalta hai, isliye beech ka lock chhoot nahi sakta.
    if (isLocked(episode.status)) throw locked();
    const blocks = change([...episode.blocks], episode);
    if (!blocks) return episode;
    if (!blocks.length) throw bad("An episode needs at least one paragraph.");
    if (blocks.length > MAX_PARAS) throw bad("There are too many paragraphs for one episode.");
    const next = { blocks, ...stats(blocks), updatedAt: new Date(), updatedBy: user._id };
    const saved = await store.episodes.updateOne(
      { _id: id, rev: episode.rev, active: true },
      { $set: next, $inc: { rev: 1 } },
    );
    if (saved.matchedCount) return { ...episode, ...next, rev: episode.rev + 1 };
    await new Promise((r) => setTimeout(r, 20 + Math.random() * 60));
  }
  throw new ApiError(409, "busy", "Several people are saving at the same time. Save again.");
}

export async function logChange(
  store: Store,
  entry: Pick<ChangeDoc, "episodeId" | "type" | "by"> & Partial<ChangeDoc>,
) {
  const _id = newId();
  await store.changes.insertOne({
    blockId: null,
    made: [],
    prev: null,
    pos: 0,
    before: "",
    after: "",
    ...entry,
    _id,
    at: new Date(),
  });
  return _id;
}

export const bumpNotes = (store: Store, episodeId: string) =>
  store.episodes.updateOne({ _id: episodeId }, { $inc: { notesRev: 1 } });

/** Hataya hua paragraph kahan wapas aaye: jiske baad tha uske baad, warna usi number ke aas-paas. */
export function placeFor(blocks: Block[], prev: string | null, pos = 0): number {
  const after = prev ? blocks.findIndex((b) => b.id === prev) : -1;
  return after >= 0 ? after + 1 : Math.min(pos, blocks.length);
}

/** Paragraph toot kar do ban jaye to note us tukde ke saath jata hai jisme uski line hai. */
export async function moveNotes(store: Store, episodeId: string, blockId: string, pieces: Block[]) {
  if (pieces.length < 2) return;
  const notes = await store.notes.find({ episodeId, blockId, quote: { $ne: "" } }).toArray();
  for (const note of notes) {
    const home = pieces.find((p) => p.text.includes(note.quote));
    if (home && home.id !== blockId)
      await store.notes.updateOne(
        { _id: note._id },
        { $set: { blockId: home.id, start: home.text.indexOf(note.quote) } },
      );
  }
  if (notes.length) await bumpNotes(store, episodeId);
}

function similarity(a: string, b: string): number {
  const wa = new Set(a.split(/\s+/));
  const wb = new Set(b.split(/\s+/));
  let common = 0;
  for (const w of wa) if (wb.has(w)) common++;
  return (2 * common) / (wa.size + wb.size);
}

/**
 * Pura text dobara upload hone par purane paragraphs ki pehchan bachata hai,
 * taaki un par lage notes apni jagah rahein.
 */
export function reconcile(old: Block[], paras: string[], by: string): Block[] {
  const n = old.length;
  const m = paras.length;
  const w = m + 1;
  const lcs = new Uint16Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      lcs[i * w + j] =
        old[i].text === paras[j]
          ? lcs[(i + 1) * w + j + 1] + 1
          : Math.max(lcs[(i + 1) * w + j], lcs[i * w + j + 1]);

  const out: Block[] = [];
  let gapOld: Block[] = [];
  let gapNew: string[] = [];
  const closeGap = () => {
    let from = 0;
    for (const text of gapNew) {
      let hit = -1;
      for (let k = from; k < gapOld.length; k++)
        if (similarity(gapOld[k].text, text) >= 0.5) {
          hit = k;
          break;
        }
      if (hit < 0) out.push(makeBlock(text, by));
      else {
        out.push({ ...makeBlock(text, by, gapOld[hit].id), rev: gapOld[hit].rev + 1 });
        from = hit + 1;
      }
    }
    gapOld = [];
    gapNew = [];
  };

  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && old[i].text === paras[j]) {
      closeGap();
      out.push(old[i++]);
      j++;
    } else if (i < n && (j >= m || lcs[(i + 1) * w + j] >= lcs[i * w + j + 1])) gapOld.push(old[i++]);
    else gapNew.push(paras[j++]);
  }
  closeGap();
  return out;
}

export const blocksToText = (blocks: Block[]) => blocks.map((b) => b.text).join("\n\n");

export async function openNoteCounts(store: Store, filter: Filter<NoteDoc> = {}) {
  const rows = await store.notes
    .aggregate<{ _id: string; n: number }>([
      { $match: { ...filter, resolved: false } },
      { $group: { _id: "$episodeId", n: { $sum: 1 } } },
    ])
    .toArray();
  return new Map(rows.map((r) => [r._id, r.n]));
}
