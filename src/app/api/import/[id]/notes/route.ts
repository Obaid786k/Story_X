import { api } from "@/lib/server/api";
import { checkOwner, findImport, readNote, rows } from "@/lib/server/imports";

export const POST = api("admin", async ({ store, user, params, body }) => {
  const story = await findImport(store, params.id, user);
  const notes = rows(body.rows, "Note").map(readNote);
  await checkOwner(store, story._id, notes);
  if (notes.length) await store.notes.insertMany(notes);
});
