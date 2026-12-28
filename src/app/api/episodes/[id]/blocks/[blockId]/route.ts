import type { Block } from "@/lib/types";
import { api, text } from "@/lib/server/api";
import { ApiError } from "@/lib/server/errors";
import { changeBlocks, logChange, makeBlock, moveNotes, parseContent, toEpisode } from "@/lib/server/episodes";

/** Paragraph dhoondho aur dekho ki beech me kisi aur ne to nahi badla. */
function locate(blocks: Block[], id: string, rev: unknown): number {
  const at = blocks.findIndex((b) => b.id === id);
  if (at < 0) throw new ApiError(410, "gone", "Someone deleted this paragraph.");
  if (blocks[at].rev !== rev)
    throw new ApiError(409, "conflict", "Someone else just changed this paragraph.", { current: blocks[at] });
  return at;
}

export const PATCH = api("team", async ({ store, user, params, body }) => {
  const paras = parseContent(text(body.text, "Paragraph", 40_000));
  const extra = paras.slice(1).map((p) => makeBlock(p, user._id));
  let before = "";
  let changed = false;
  let prev: string | null = null;
  let pos = 0;
  let pieces: Block[] = [];
  const episode = await changeBlocks(store, params.id, user, (blocks) => {
    const at = locate(blocks, params.blockId, body.rev);
    const old = blocks[at];
    before = old.text;
    prev = blocks[at - 1]?.id ?? null;
    pos = at;
    changed = old.text !== paras[0] || extra.length > 0;
    if (!changed) return null;
    pieces = [{ ...makeBlock(paras[0], user._id, old.id), rev: old.rev + 1 }, ...extra];
    blocks.splice(at, 1, ...pieces);
    return blocks;
  });
  if (changed) {
    await moveNotes(store, params.id, params.blockId, pieces);
    await logChange(store, {
      episodeId: params.id,
      type: "edit",
      by: user._id,
      blockId: params.blockId,
      made: extra.map((b) => b.id),
      prev,
      pos,
      before,
      after: paras.join("\n"),
    });
  }
  return { episode: toEpisode(episode, null) };
});

export const DELETE = api("team", async ({ store, user, params, body }) => {
  let before = "";
  let prev: string | null = null;
  let pos = 0;
  const episode = await changeBlocks(store, params.id, user, (blocks) => {
    const at = locate(blocks, params.blockId, body.rev);
    before = blocks[at].text;
    prev = blocks[at - 1]?.id ?? null;
    pos = at;
    blocks.splice(at, 1);
    return blocks;
  });
  const changeId = await logChange(store, {
    episodeId: params.id,
    type: "delete",
    by: user._id,
    blockId: params.blockId,
    prev,
    pos,
    before,
  });
  return { episode: toEpisode(episode, null), changeId };
});
