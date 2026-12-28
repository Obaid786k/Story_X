import { api } from "@/lib/server/api";
import { checkEpisode } from "@/lib/server/episodes";
import { bad } from "@/lib/server/errors";

export const PUT = api("team", async ({ store, user, params, body }) => {
  const pct = Number(body.pct);
  if (!Number.isFinite(pct)) throw bad("Reading progress is not valid.");
  await checkEpisode(store, params.id, user);
  await store.progress.updateOne(
    { _id: `${user._id}:${params.id}` },
    {
      $set: {
        userId: user._id,
        episodeId: params.id,
        blockId: typeof body.blockId === "string" ? body.blockId.slice(0, 40) : null,
        pct: Math.min(100, Math.max(0, Math.round(pct))),
        at: new Date(),
      },
    },
    { upsert: true },
  );
});
