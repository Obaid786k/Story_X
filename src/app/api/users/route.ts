import { api, oneOf, text } from "@/lib/server/api";
import { createUser, toTeamUser } from "@/lib/server/auth";
import { bad } from "@/lib/server/errors";

export const GET = api("admin", async ({ store }) => {
  const users = await store.users.find().sort({ createdAt: 1 }).toArray();
  return { users: users.map(toTeamUser) };
});

export const POST = api("admin", async ({ store, body }) => {
  if (typeof body.password !== "string") throw bad("Enter a password.");
  const user = await createUser(store, {
    username: text(body.username, "Username", 60),
    name: text(body.name, "Name", 40),
    role: oneOf(body.role, ["admin", "member"] as const, "Role"),
    password: body.password,
    tempPassword: true,
  });
  return { user: toTeamUser(user) };
});
