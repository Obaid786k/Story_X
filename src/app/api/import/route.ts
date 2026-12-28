import { api } from "@/lib/server/api";
import { matchPeople, readStory, rows } from "@/lib/server/imports";
import { createStory } from "@/lib/server/stories";

/**
 * Backup se kahani wapas lana, pehla kadam: hamesha ek nayi, chhupi hui kahani banti hai.
 * Phir episodes, notes aur itihaas alag-alag aate hain, aur sab aa jaye tab PATCH /api/import/[id] use chalu karta hai.
 */
export const POST = api("admin", async ({ store, user, body }) => {
  const people = await matchPeople(store, rows(body.team, "Team", 5000));
  const form = readStory(body, people);
  const id = await createStory(store, { ...form, importing: user._id }, false);
  return { id, people: Object.fromEntries(people), adminOnly: !form.everyone && !form.members.length };
});
