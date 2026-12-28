import type { Filter } from "mongodb";
import { api } from "@/lib/server/api";
import type { ChangeDoc } from "@/lib/server/db";
import { checkEpisode, toChange } from "@/lib/server/episodes";
import { findStory } from "@/lib/server/stories";

const PAGE = 40;

/** Kisne kya badla. ?story= poori kahani, ?episode= ek episode, ?block= ek paragraph, ?before= aur purane. */
export const GET = api("team", async ({ req, store, user }) => {
  const q = req.nextUrl.searchParams;
  const filter: Filter<ChangeDoc> = {};
  const episode = q.get("episode");
  const block = q.get("block");
  const before = new Date(q.get("before") ?? "");
  if (episode) {
    await checkEpisode(store, episode, user);
    filter.episodeId = episode;
  } else {
    const story = await findStory(store, q.get("story") ?? "", user);
    filter.episodeId = { $in: await store.episodes.distinct("_id", { storyId: story._id }) };
  }
  if (block) filter.$or = [{ blockId: block }, { made: block }];
  if (!Number.isNaN(before.getTime())) filter.at = { $lt: before };

  // Poore episode wale badlav ka text screen par nahi dikhta aur bahut bada hota hai, isliye database se mangate hi nahi.
  const whole = {
    $or: [
      { $eq: ["$type", "replace"] },
      { $and: [{ $eq: ["$type", "restore"] }, { $eq: ["$blockId", null] }] },
    ],
  };
  const rows = await store.changes
    .aggregate<ChangeDoc>([
      { $match: filter },
      { $sort: { at: -1 } },
      { $limit: PAGE + 1 },
      { $set: { before: { $cond: [whole, "", "$before"] }, after: { $cond: [whole, "", "$after"] } } },
    ])
    .toArray();
  const page = rows.slice(0, PAGE);
  const episodes = await store.episodes
    .find({ _id: { $in: [...new Set(page.map((c) => c.episodeId))] } }, { projection: { order: 1, title: 1, active: 1 } })
    .toArray();
  const names = new Map(episodes.map((e) => [e._id, { order: e.order, title: e.title, removed: !e.active }]));
  return {
    changes: page.map((c) => ({ ...toChange(c), episode: names.get(c.episodeId) })),
    more: rows.length > PAGE,
  };
});
