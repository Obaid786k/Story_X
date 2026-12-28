import { api, text } from "@/lib/server/api";
import { newId } from "@/lib/server/auth";
import { notFound } from "@/lib/server/errors";
import { bumpNotes, checkEpisode, toNote } from "@/lib/server/episodes";

export const POST = api("team", async ({ store, user, params, body }) => {
  const reply = {
    id: newId(),
    by: user._id,
    text: text(body.text, "Reply", 4000),
    at: new Date().toISOString(),
  };
  const target = await store.notes.findOne({ _id: params.id }, { projection: { episodeId: 1 } });
  if (!target) throw notFound("This note has been deleted.");
  await checkEpisode(store, target.episodeId, user);
  const note = await store.notes.findOneAndUpdate(
    { _id: params.id },
    { $push: { replies: reply } },
    { returnDocument: "after" },
  );
  if (!note) throw notFound("This note has been deleted.");
  await bumpNotes(store, note.episodeId);
  return { note: toNote(note) };
});
