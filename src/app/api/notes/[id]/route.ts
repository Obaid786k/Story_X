import { api, oneOf, text } from "@/lib/server/api";
import type { NoteDoc, Store, UserDoc } from "@/lib/server/db";
import { ApiError, notFound } from "@/lib/server/errors";
import { bumpNotes, checkEpisode, toNote } from "@/lib/server/episodes";

async function find(store: Store, id: string, user: UserDoc) {
  const note = await store.notes.findOne({ _id: id });
  if (!note) throw notFound("This note has been deleted.");
  await checkEpisode(store, note.episodeId, user);
  return note;
}

function mustOwn(note: NoteDoc, user: UserDoc) {
  if (note.by !== user._id && user.role !== "admin")
    throw new ApiError(403, "forbidden", "Only the author or an admin can change this note.");
}

export const PATCH = api("team", async ({ store, user, params, body }) => {
  const note = await find(store, params.id, user);
  const set: Partial<NoteDoc> = {};
  if (body.text !== undefined || body.kind !== undefined) {
    mustOwn(note, user);
    if (body.text !== undefined) {
      set.text = text(body.text, "Note", 4000);
      set.edited = true;
    }
    if (body.kind !== undefined)
      set.kind = oneOf(body.kind, ["fix", "idea", "ask", "voice"] as const, "Note type");
  }
  if (typeof body.resolved === "boolean") {
    set.resolved = body.resolved;
    set.resolvedBy = body.resolved ? user._id : null;
    set.resolvedAt = body.resolved ? new Date() : null;
  }
  if (Object.keys(set).length) {
    await store.notes.updateOne({ _id: note._id }, { $set: set });
    await bumpNotes(store, note.episodeId);
  }
  return { note: toNote({ ...note, ...set }) };
});

export const DELETE = api("team", async ({ store, user, params }) => {
  const note = await find(store, params.id, user);
  mustOwn(note, user);
  await store.notes.deleteOne({ _id: note._id });
  await bumpNotes(store, note.episodeId);
});
