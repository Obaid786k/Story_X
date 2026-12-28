import { api, oneOf, text } from "@/lib/server/api";
import { newId } from "@/lib/server/auth";
import type { NoteDoc } from "@/lib/server/db";
import { ApiError } from "@/lib/server/errors";
import { bumpNotes, checkEpisode, findEpisode, toNote } from "@/lib/server/episodes";

export const GET = api("team", async ({ store, user, params }) => {
  await checkEpisode(store, params.id, user);
  const notes = await store.notes.find({ episodeId: params.id }).sort({ at: 1 }).limit(1000).toArray();
  return { notes: notes.map(toNote) };
});

export const POST = api("team", async ({ store, user, params, body }) => {
  const episode = await findEpisode(store, params.id, user);
  const block = episode.blocks.find((b) => b.id === body.blockId);
  if (!block) throw new ApiError(410, "gone", "Someone deleted this paragraph.");
  const wanted = typeof body.quote === "string" ? body.quote.slice(0, 2000) : "";
  const start = typeof body.start === "number" && body.start >= 0 ? Math.floor(body.start) : 0;
  const quote = block.text.includes(wanted) ? wanted : "";
  const note: NoteDoc = {
    _id: newId(),
    episodeId: episode._id,
    blockId: block.id,
    quote,
    start: block.text.startsWith(quote, start) ? start : block.text.indexOf(quote),
    kind: oneOf(body.kind, ["fix", "idea", "ask", "voice"] as const, "Note type"),
    text: text(body.text, "Note", 4000),
    by: user._id,
    at: new Date(),
    edited: false,
    resolved: false,
    resolvedBy: null,
    resolvedAt: null,
    replies: [],
  };
  await store.notes.insertOne(note);
  await bumpNotes(store, episode._id);
  return { note: toNote(note) };
});
