import { api } from "@/lib/server/api";
import { toPerson } from "@/lib/server/auth";
import { checkEpisode } from "@/lib/server/episodes";

const FRESH_MS = 45_000;

/** Har kuch second me app poochta hai: kuch badla kya, aur abhi yahan kaun hai? */
export const POST = api("team", async ({ store, user, params, body }) => {
  const episode = await checkEpisode(store, params.id, user);
  const now = new Date();
  await store.presence.updateOne(
    { _id: user._id },
    {
      $set: {
        episodeId: params.id,
        blockId: typeof body.blockId === "string" ? body.blockId : null,
        editing: body.editing === true,
        at: now,
      },
    },
    { upsert: true },
  );
  const here = await store.presence
    .find({ episodeId: params.id, _id: { $ne: user._id }, at: { $gt: new Date(now.getTime() - FRESH_MS) } })
    .toArray();
  const users = here.length ? await store.users.find({ _id: { $in: here.map((p) => p._id) } }).toArray() : [];
  return {
    rev: episode.rev,
    notesRev: episode.notesRev,
    people: users.map((u) => {
      const p = here.find((x) => x._id === u._id)!;
      return { ...toPerson(u), blockId: p.blockId, editing: p.editing };
    }),
  };
});

export const DELETE = api("team", async ({ store, user, params }) => {
  await store.presence.deleteOne({ _id: user._id, episodeId: params.id });
});
