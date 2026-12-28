import { api } from "@/lib/server/api";
import { currentUser, endSession } from "@/lib/server/auth";

export const POST = api("public", async ({ store }) => {
  const user = await currentUser(store);
  if (user) await store.presence.deleteOne({ _id: user._id });
  await endSession();
});
