import { api, oneOf, text } from "@/lib/server/api";
import { checkPassword, hashPassword, toTeamUser } from "@/lib/server/auth";
import { bad, notFound } from "@/lib/server/errors";
import type { UserDoc } from "@/lib/server/db";

export const PATCH = api("admin", async ({ store, user: admin, params, body }) => {
  const target = await store.users.findOne({ _id: params.id });
  if (!target) throw notFound("Member not found.");
  const set: Partial<UserDoc> = {};
  if (body.name !== undefined) set.name = text(body.name, "Name", 40);
  if (body.role !== undefined) set.role = oneOf(body.role, ["admin", "member"] as const, "Role");
  if (typeof body.active === "boolean") set.active = body.active;
  if (target._id === admin._id && (set.role === "member" || set.active === false))
    throw bad("You cannot remove your own admin role. Another admin has to do it.");
  if (body.password !== undefined) {
    if (typeof body.password !== "string") throw bad("Enter a password.");
    if (target._id === admin._id) throw bad("Change your own password on the Profile page.");
    set.passHash = await hashPassword(checkPassword(body.password));
    set.tempPassword = true;
  }
  // Password badla ya account band hua to us member ke purane login turant khatam.
  if (set.passHash || set.active === false) set.sessionVersion = target.sessionVersion + 1;
  if (Object.keys(set).length) await store.users.updateOne({ _id: target._id }, { $set: set });
  return { user: toTeamUser({ ...target, ...set }) };
});
