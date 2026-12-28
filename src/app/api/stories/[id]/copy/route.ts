import { api, text } from "@/lib/server/api";
import { newId } from "@/lib/server/auth";
import { addEpisodes, copyEpisode, logChange } from "@/lib/server/episodes";
import { bad, notFound } from "@/lib/server/errors";
import { createStory, findStory, readStoryForm } from "@/lib/server/stories";

/**
 * Chune hue episodes ki alag copy: nayi kahani me (target = form), ya pehle se bani doosri kahani me (target = id).
 * Sirf naye kagaz jodta hai, isliye asli episode final ho to bhi chalta hai aur use kuch nahi hota.
 */
export const POST = api("admin", async ({ store, user, params, body }) => {
  const source = await findStory(store, params.id, user);
  if (!Array.isArray(body.episodes) || !body.episodes.length || body.episodes.length > 9999)
    throw bad("Choose at least one episode.");
  const ids = [...new Set(body.episodes.map((id) => text(id, "Episode", 40)))];
  if (typeof body.copyNotes !== "boolean") throw bad("Choose whether to copy the notes.");

  const { target } = body;
  const existing = typeof target === "string" ? await findStory(store, target, user) : null;
  if (existing?._id === source._id) throw bad("You cannot copy into the same story. Choose another story.");
  if (!existing && (!target || typeof target !== "object" || Array.isArray(target)))
    throw bad("Choose where to copy to.");
  const form = existing ? null : await readStoryForm(store, target as Record<string, unknown>);

  const originals = await store.episodes
    .find({ _id: { $in: ids }, storyId: source._id, active: true })
    .sort({ order: 1 })
    .toArray();
  if (originals.length !== ids.length)
    throw notFound("Some of the selected episodes are no longer in this story. Choose again.");
  const openNotes = body.copyNotes
    ? await store.notes.find({ episodeId: { $in: ids }, resolved: false }).toArray()
    : [];

  // Nayi kahani poori hone tak chhupi rehti hai.
  const storyId = existing?._id ?? (await createStory(store, form!, false));
  const copies = originals.map((e) => copyEpisode(e, storyId, user._id));
  const copyOf = new Map(originals.map((e, i) => [e._id, copies[i]._id]));
  const notes = openNotes.map((n) => ({ ...n, _id: newId(), episodeId: copyOf.get(n.episodeId)! }));

  try {
    // Episode sabse aakhir me, taaki team ko dikhte hi notes aur itihaas uske saath hon.
    if (notes.length) await store.notes.insertMany(notes);
    const logs = await Promise.allSettled(
      originals.map((e, i) =>
        logChange(store, {
          episodeId: copies[i]._id,
          type: "copy",
          by: user._id,
          before: source.title,
          after: String(e.order),
        }),
      ),
    );
    const failed = logs.find((l) => l.status === "rejected");
    if (failed) throw failed.reason;
    await addEpisodes(store, storyId, copies);
    if (!existing) await store.stories.updateOne({ _id: storyId }, { $set: { active: true } });
  } catch (err) {
    if (existing) {
      // Sirf isi baar jode gaye kagaz hatao. Us kahani me pehle se jo tha, wo waisa hi rehta hai.
      const made = copies.map((e) => e._id);
      await Promise.all([
        store.episodes.deleteMany({ _id: { $in: made } }),
        store.notes.deleteMany({ _id: { $in: notes.map((n) => n._id) } }),
        store.changes.deleteMany({ episodeId: { $in: made }, type: "copy" }),
      ]).catch((again) => console.error("Copy cleanup failed:", again));
    }
    throw err;
  }
  return { id: storyId, count: copies.length };
});
