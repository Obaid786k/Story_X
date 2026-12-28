import { api } from "@/lib/server/api";
import { newId } from "@/lib/server/auth";
import { forbidden } from "@/lib/server/errors";
import { listStories, readStoryForm } from "@/lib/server/stories";

export const GET = api("team", async ({ req, store, user }) => {
  const trash = req.nextUrl.searchParams.has("trash");
  if (trash && user.role !== "admin") throw forbidden();
  return { stories: await listStories(store, user, trash) };
});

export const POST = api("admin", async ({ store, body }) => {
  const form = await readStoryForm(store, body);
  const now = new Date();
  const _id = newId();
  await store.stories.insertOne({ _id, ...form, active: true, createdAt: now, updatedAt: now });
  return { id: _id };
});
