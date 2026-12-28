import { api } from "@/lib/server/api";
import { notFound } from "@/lib/server/errors";
import { readStoryForm } from "@/lib/server/stories";

export const PATCH = api("admin", async ({ store, params, body }) => {
  const set = body.active === true ? { active: true } : await readStoryForm(store, body);
  const saved = await store.stories.updateOne({ _id: params.id }, { $set: set });
  if (!saved.matchedCount) throw notFound("Story not found.");
});

/** Kahani chhup jati hai, mitti nahi. Admin wapas la sakta hai. */
export const DELETE = api("admin", async ({ store, params }) => {
  const saved = await store.stories.updateOne({ _id: params.id }, { $set: { active: false } });
  if (!saved.matchedCount) throw notFound("Story not found.");
});
