import type { EpisodeDoc } from "@/lib/server/db";
import { api, text, whole } from "@/lib/server/api";
import { ApiError, forbidden } from "@/lib/server/errors";
import { findStory } from "@/lib/server/stories";
import {
  logChange,
  MAX_EPISODE_CHARS,
  newEpisode,
  openNoteCounts,
  parseContent,
  toMeta,
  toProgress,
} from "@/lib/server/episodes";

export const GET = api("team", async ({ req, store, user, params }) => {
  const story = await findStory(store, params.id, user);
  const trash = req.nextUrl.searchParams.has("trash");
  if (trash && user.role !== "admin") throw forbidden();
  const [episodes, counts, progress] = await Promise.all([
    store.episodes
      .find<Omit<EpisodeDoc, "blocks">>({ storyId: story._id, active: !trash }, { projection: { blocks: 0 } })
      .sort({ order: 1 })
      .toArray(),
    openNoteCounts(store),
    store.progress.find({ userId: user._id }).toArray(),
  ]);
  const mine = new Map(progress.map((p) => [p.episodeId, p]));
  return {
    episodes: episodes.map((e) => toMeta(e, counts.get(e._id) ?? 0, toProgress(mine.get(e._id)))),
  };
});

export const POST = api("admin", async ({ store, user, params, body }) => {
  const story = await findStory(store, params.id, user);
  const order = whole(body.order, "Episode number", 1, 9999);
  const title = text(body.title ?? "", "Title", 120, 0);
  const paras = parseContent(text(body.text, "Episode text", MAX_EPISODE_CHARS));
  const episode = newEpisode(story._id, order, title, paras, user._id);
  try {
    await store.episodes.insertOne(episode);
  } catch (err) {
    if ((err as { code?: number }).code === 11000)
      throw new ApiError(409, "order-taken", `Episode ${order} already exists in this story.`);
    throw err;
  }
  await logChange(store, { episodeId: episode._id, type: "upload", by: user._id });
  return { id: episode._id };
});
