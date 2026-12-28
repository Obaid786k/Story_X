import { api, text } from "@/lib/server/api";
import { login, startSession, toMe } from "@/lib/server/auth";
import { bad } from "@/lib/server/errors";

export const POST = api("public", async ({ req, store, body }) => {
  const username = text(body.username, "Username", 60);
  if (typeof body.password !== "string" || !body.password) throw bad("Enter your password.");
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() || "local";
  const user = await login(store, username, body.password.slice(0, 200), ip);
  const proto = req.headers.get("x-forwarded-proto") ?? req.nextUrl.protocol.replace(":", "");
  await startSession(user, proto.split(",")[0] === "https");
  await store.users.updateOne({ _id: user._id }, { $set: { lastSeenAt: new Date() } });
  return { me: toMe(user) };
});
