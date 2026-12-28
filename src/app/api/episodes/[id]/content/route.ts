import { api, text } from "@/lib/server/api";
import {
  blocksToText,
  changeBlocks,
  logChange,
  MAX_EPISODE_CHARS,
  parseContent,
  reconcile,
} from "@/lib/server/episodes";

/** Admin pura episode dobara upload karta hai. */
export const PUT = api("admin", async ({ store, user, params, body }) => {
  const paras = parseContent(text(body.text, "Episode text", MAX_EPISODE_CHARS));
  let before = "";
  const episode = await changeBlocks(store, params.id, user, (blocks) => {
    before = blocksToText(blocks);
    return before === paras.join("\n\n") ? null : reconcile(blocks, paras, user._id);
  });
  const after = blocksToText(episode.blocks);
  if (after !== before)
    await logChange(store, { episodeId: params.id, type: "replace", by: user._id, before, after });
  return { id: params.id, changed: after !== before };
});
