import { api } from "@/lib/server/api";
import { toNote } from "@/lib/server/episodes";
import { findStory } from "@/lib/server/stories";

/** Ek kahani ke sab episodes ke notes ek jagah. */
export const GET = api("team", async ({ req, store, user }) => {
  const story = await findStory(store, req.nextUrl.searchParams.get("story") ?? "", user);
  const resolved = req.nextUrl.searchParams.get("done") === "1";
  const episodes = await store.episodes
    .find({ storyId: story._id, active: true }, { projection: { order: 1, title: 1 } })
    .toArray();
  const names = new Map(episodes.map((e) => [e._id, { order: e.order, title: e.title }]));
  const notes = await store.notes
    .find({ resolved, episodeId: { $in: [...names.keys()] } })
    .sort({ at: -1 })
    .limit(400)
    .toArray();
  return { notes: notes.map((n) => ({ ...toNote(n), episode: names.get(n.episodeId)! })) };
});
