import { api } from "@/lib/server/api";
import { checkOwner, findImport, readChange, rows } from "@/lib/server/imports";

/** Purana itihaas, apni purani tareekh ke saath. Isliye logChange() nahi, jo aaj ki tareekh lagata hai. */
export const POST = api("admin", async ({ store, user, params, body }) => {
  const story = await findImport(store, params.id, user);
  const changes = rows(body.rows, "Change").map(readChange);
  await checkOwner(store, story._id, changes);
  if (changes.length) await store.changes.insertMany(changes);
});
