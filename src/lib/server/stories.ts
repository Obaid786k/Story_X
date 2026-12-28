import type { Cover, Story } from "@/lib/types";
import { COVERS } from "@/lib/labels";
import { oneOf, text } from "./api";
import { newId } from "./auth";
import type { Store, StoryDoc, UserDoc } from "./db";
import { bad, notFound } from "./errors";

const canOpen = (user: UserDoc, story: StoryDoc) =>
  story.active && (user.role === "admin" || story.everyone || story.members.includes(user._id));

export async function mayOpen(store: Store, user: UserDoc, storyId: string): Promise<boolean> {
  const story = await store.stories.findOne({ _id: storyId });
  return !!story && canOpen(user, story);
}

export async function findStory(store: Store, id: string, user: UserDoc): Promise<StoryDoc> {
  const story = await store.stories.findOne({ _id: id });
  if (!story || !canOpen(user, story))
    throw notFound("Story not found. It may have been removed, or you may not have access to it.");
  return story;
}

/** User ko dikhne wali kahaniyan, sabse haal me badli hui pehle. */
export async function listStories(store: Store, user: UserDoc, trash = false): Promise<Story[]> {
  const all = await store.stories.find({ active: !trash, importing: { $exists: false } }).toArray();
  const stories = trash ? all : all.filter((s) => canOpen(user, s));
  const episodes = await store.episodes
    .find({ storyId: { $in: stories.map((s) => s._id) }, active: true }, { projection: { storyId: 1, updatedAt: 1 } })
    .toArray();
  const notes = await store.notes
    .aggregate<{ _id: string; n: number }>([
      { $match: { episodeId: { $in: episodes.map((e) => e._id) }, resolved: false } },
      { $group: { _id: "$episodeId", n: { $sum: 1 } } },
    ])
    .toArray();
  const open = new Map(notes.map((n) => [n._id, n.n]));
  return stories
    .map((s): Story => {
      const mine = episodes.filter((e) => e.storyId === s._id);
      const latest = Math.max(s.updatedAt.getTime(), ...mine.map((e) => e.updatedAt.getTime()));
      return {
        id: s._id,
        title: s.title,
        tagline: s.tagline,
        cover: s.cover,
        episodes: mine.length,
        openNotes: mine.reduce((sum, e) => sum + (open.get(e._id) ?? 0), 0),
        updatedAt: new Date(latest).toISOString(),
        ...(user.role === "admin" && { everyone: s.everyone, members: s.members }),
      };
    })
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

/** Admin ke form se aayi jankari ko jaanch kar lena. */
export async function readStoryForm(store: Store, body: Record<string, unknown>) {
  const everyone = body.everyone !== false;
  const wanted = Array.isArray(body.members) ? body.members.filter((m) => typeof m === "string").slice(0, 500) : [];
  const found = everyone ? [] : await store.users.find({ _id: { $in: wanted as string[] } }).toArray();
  if (!everyone && !found.length) throw bad("Choose at least one member, or show it to the whole team.");
  return {
    title: text(body.title, "Story name", 60),
    tagline: text(body.tagline ?? "", "Tagline", 120, 0),
    cover: oneOf(body.cover ?? "haldi", Object.keys(COVERS) as Cover[], "Cover color"),
    everyone,
    members: found.map((u) => u._id),
  };
}

/** Nayi kahani. active: false ho to team ko tab tak nahi dikhti jab tak use chalu na karo. */
export async function createStory(
  store: Store,
  form: Awaited<ReturnType<typeof readStoryForm>> & Pick<StoryDoc, "importing">,
  active = true,
): Promise<string> {
  const _id = newId();
  const now = new Date();
  await store.stories.insertOne({ _id, ...form, active, createdAt: now, updatedAt: now });
  return _id;
}
