import bcrypt from "bcryptjs";
import { api, text } from "@/lib/server/api";
import { checkPassword, hashPassword, startSession, toMe, toPerson } from "@/lib/server/auth";
import { bad } from "@/lib/server/errors";

export const GET = api("team", async ({ store, user }) => {
  const people = await store.users.find().sort({ createdAt: 1 }).toArray();
  if (!user.lastSeenAt || Date.now() - user.lastSeenAt.getTime() > 5 * 60_000)
    await store.users.updateOne({ _id: user._id }, { $set: { lastSeenAt: new Date() } });
  return { me: toMe(user), people: people.map(toPerson) };
});

export const PATCH = api("team", async ({ req, store, user, body }) => {
  const next = { ...user };
  if (body.name !== undefined) next.name = text(body.name, "Name", 40);
  if (body.newPassword !== undefined) {
    if (typeof body.newPassword !== "string" || typeof body.password !== "string")
      throw bad("Enter both your current and new password.");
    if (!(await bcrypt.compare(body.password, user.passHash))) throw bad("Your current password is wrong.");
    next.passHash = await hashPassword(checkPassword(body.newPassword));
    next.sessionVersion = user.sessionVersion + 1;
    next.tempPassword = false;
  }
  const { _id, ...fields } = next;
  await store.users.updateOne(
    { _id },
    {
      $set: {
        name: fields.name,
        passHash: fields.passHash,
        sessionVersion: fields.sessionVersion,
        tempPassword: fields.tempPassword,
      },
    },
  );
  // Baaki devices logout ho jate hain, yeh wala chalta rehta hai.
  if (next.sessionVersion !== user.sessionVersion)
    await startSession(next, (req.headers.get("x-forwarded-proto") ?? req.nextUrl.protocol).startsWith("https"));
  return { me: toMe(next) };
});
