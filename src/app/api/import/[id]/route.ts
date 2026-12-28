import { api, whole } from "@/lib/server/api";
import { ApiError } from "@/lib/server/errors";
import { findImport } from "@/lib/server/imports";

/** Aakhri kadam: ginti mile tabhi kahani chalu hoti hai, warna chhupi rehti hai. */
export const PATCH = api("admin", async ({ store, user, params, body }) => {
  const story = await findImport(store, params.id, user);
  const ids = await store.episodes.distinct("_id", { storyId: story._id });
  const [notes, changes] = await Promise.all([
    store.notes.countDocuments({ episodeId: { $in: ids } }),
    store.changes.countDocuments({ episodeId: { $in: ids } }),
  ]);
  if (
    ids.length !== whole(body.episodes, "Episode count", 0, 1e9) ||
    notes !== whole(body.notes, "Note count", 0, 1e9) ||
    changes !== whole(body.changes, "Change count", 0, 1e9)
  )
    throw new ApiError(409, "incomplete", "The story did not arrive in full. Try again.");
  await store.stories.updateOne(
    { _id: story._id, active: false, importing: user._id },
    { $set: { active: true }, $unset: { importing: "" } },
  );
});
