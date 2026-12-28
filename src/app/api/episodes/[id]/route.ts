import { api, oneOf, text, whole } from "@/lib/server/api";
import { ApiError, forbidden, notFound } from "@/lib/server/errors";
import { findEpisode, locked, logChange, toEpisode, toProgress } from "@/lib/server/episodes";
import { mayOpen } from "@/lib/server/stories";
import type { EpisodeDoc } from "@/lib/server/db";
import { isLocked } from "@/lib/labels";
import type { ChangeType } from "@/lib/types";

export const GET = api("team", async ({ store, user, params }) => {
  const [episode, progress] = await Promise.all([
    findEpisode(store, params.id, user),
    store.progress.findOne({ _id: `${user._id}:${params.id}` }),
  ]);
  return toEpisode(episode, toProgress(progress));
});

export const PATCH = api("team", async ({ store, user, params, body }) => {
  const episode = await store.episodes.findOne({ _id: params.id });
  if (!episode || !(await mayOpen(store, user, episode.storyId)) || (!episode.active && user.role !== "admin"))
    throw notFound("Episode not found. It may have been removed.");
  const set: Partial<EpisodeDoc> = {};
  const log: { type: ChangeType; before: string; after: string }[] = [];

  if (body.title !== undefined) {
    set.title = text(body.title, "Title", 120, 0);
    if (set.title !== episode.title) {
      if (isLocked(episode.status)) throw locked();
      log.push({ type: "title", before: episode.title, after: set.title });
    }
  }
  if (body.status !== undefined) {
    set.status = oneOf(body.status, ["draft", "review", "final", "published"] as const, "Status");
    if (set.status !== episode.status) {
      if (user.role !== "admin" && (isLocked(episode.status) || isLocked(set.status)))
        throw new ApiError(
          403,
          "forbidden",
          "Only an admin can mark an episode final or published, or reopen it. Ask your admin.",
        );
      log.push({ type: "status", before: episode.status, after: set.status });
    }
  }
  if (body.order !== undefined || body.active !== undefined) {
    if (user.role !== "admin") throw forbidden();
    if (body.order !== undefined) set.order = whole(body.order, "Episode number", 1, 9999);
    if (body.active === true && !episode.active) {
      set.active = true;
      log.push({ type: "bring-back", before: "", after: "" });
    }
  }
  if (!Object.keys(set).length) return;
  try {
    // Upar ki jaanch jis status par hui, save bhi usi par ho. Beech me badla ho to kuch save nahi hota.
    const saved = await store.episodes.updateOne(
      { _id: episode._id, status: episode.status },
      { $set: set, $inc: { rev: 1 } },
    );
    if (!saved.matchedCount)
      throw new ApiError(409, "busy", "Someone else just changed the status of this episode. Try again.");
  } catch (err) {
    if ((err as { code?: number }).code === 11000)
      throw new ApiError(
        409,
        "order-taken",
        `Episode ${set.order ?? episode.order} already exists. Change its number first.`,
      );
    throw err;
  }
  for (const entry of log) await logChange(store, { episodeId: episode._id, by: user._id, ...entry });
});

export const DELETE = api("admin", async ({ store, user, params }) => {
  const episode = await findEpisode(store, params.id, user);
  await store.episodes.updateOne({ _id: episode._id }, { $set: { active: false }, $inc: { rev: 1 } });
  await logChange(store, { episodeId: episode._id, type: "remove", by: user._id });
});
