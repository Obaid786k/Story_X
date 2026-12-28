import { api } from "@/lib/server/api";
import { addEpisodes } from "@/lib/server/episodes";
import { findImport, readEpisode } from "@/lib/server/imports";

/** Ek baar me ek episode. Naya kagaz judta hai, isliye status "final" ho to bhi chalta hai. */
export const POST = api("admin", async ({ store, user, params, body }) => {
  const story = await findImport(store, params.id, user);
  const episode = readEpisode(body, story._id, user);
  await addEpisodes(store, story._id, [episode]);
  return { id: episode._id };
});
