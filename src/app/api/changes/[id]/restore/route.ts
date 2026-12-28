import type { Block } from "@/lib/types";
import { splitParas } from "@/lib/text";
import { api } from "@/lib/server/api";
import { bad, forbidden, notFound } from "@/lib/server/errors";
import { blocksToText, bumpNotes, changeBlocks, logChange, makeBlock, placeFor, reconcile, toEpisode } from "@/lib/server/episodes";

/** Ek badlav ko palatna. Palatna bhi history me likha jata hai, isliye kuch khota nahi. */
export const POST = api("team", async ({ store, user, params }) => {
  const change = await store.changes.findOne({ _id: params.id });
  if (!change) throw notFound("This change was not found.");
  const { type, blockId } = change;
  if (!["edit", "restore", "insert", "delete", "replace"].includes(type))
    throw bad("This change cannot be undone.");
  const whole = type === "replace" || !blockId;
  if (whole && user.role !== "admin") throw forbidden();

  let before = "";
  let after = "";
  let made: string[] = [];
  let prev: string | null = null;
  let pos = 0;
  let done = true;
  let removed: string[] = [];

  const episode = await changeBlocks(store, change.episodeId, user, (blocks) => {
    made = [];
    if (whole) {
      before = blocksToText(blocks);
      after = change.before;
      return reconcile(blocks, splitParas(change.before), user._id);
    }
    const lines = splitParas(change.before);
    const at = blocks.findIndex((b) => b.id === blockId);
    // Us badlav se jo naye paragraph bane the, unhe hata do agar baad me kisi ne chhua nahi.
    const leftovers = change.made.filter(
      (id) => id !== blockId && blocks.some((b) => b.id === id && b.rev === 1),
    );
    removed = leftovers;
    prev = at >= 0 ? (blocks[at - 1]?.id ?? null) : change.prev;
    pos = at >= 0 ? at : change.pos;
    before = [blocks[at], ...blocks.filter((b) => leftovers.includes(b.id))]
      .filter(Boolean)
      .map((b) => b.text)
      .join("\n");

    if (!lines.length) {
      // Joda gaya paragraph wapas hatana hai.
      after = "";
      const gone = [blockId, ...leftovers];
      const rest = blocks.filter((b) => !gone.includes(b.id));
      if (rest.length === blocks.length) {
        done = false;
        return null;
      }
      return rest;
    }
    const pieces: Block[] = lines.map((line, i) =>
      i === 0
        ? { ...makeBlock(line, user._id, blockId!), rev: (blocks[at]?.rev ?? 1) + 1 }
        : makeBlock(line, user._id),
    );
    made = pieces.slice(1).map((p) => p.id);
    after = lines.join("\n");
    if (at >= 0) blocks.splice(at, 1, ...pieces);
    else blocks.splice(placeFor(blocks, change.prev, change.pos), 0, ...pieces);
    return blocks.filter((b) => !leftovers.includes(b.id));
  });

  if (!done) throw bad("This paragraph has already been deleted.");
  if (removed.length && blockId) {
    // Hate hue tukdon ke notes wapas asli paragraph par.
    await store.notes.updateMany(
      { episodeId: change.episodeId, blockId: { $in: removed } },
      { $set: { blockId } },
    );
    await bumpNotes(store, change.episodeId);
  }
  await logChange(store, {
    episodeId: change.episodeId,
    type: "restore",
    by: user._id,
    blockId: whole ? null : blockId,
    made,
    prev,
    pos,
    before,
    after,
  });
  return { episode: toEpisode(episode, null), blockId };
});
