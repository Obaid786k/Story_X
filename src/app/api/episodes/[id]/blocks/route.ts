import { api, text } from "@/lib/server/api";
import { changeBlocks, logChange, makeBlock, parseContent, placeFor, toEpisode } from "@/lib/server/episodes";

export const POST = api("team", async ({ store, user, params, body }) => {
  const paras = parseContent(text(body.text, "Paragraph", 40_000));
  const after = typeof body.after === "string" ? body.after : null;
  const hint = typeof body.pos === "number" && body.pos >= 0 ? Math.floor(body.pos) : Infinity;
  const fresh = paras.map((p) => makeBlock(p, user._id));
  let prev: string | null = null;
  let pos = 0;
  const episode = await changeBlocks(store, params.id, user, (blocks) => {
    const index = after ? placeFor(blocks, after, hint) : 0;
    prev = blocks[index - 1]?.id ?? null;
    pos = index;
    blocks.splice(index, 0, ...fresh);
    return blocks;
  });
  await logChange(store, {
    episodeId: params.id,
    type: "insert",
    by: user._id,
    blockId: fresh[0].id,
    made: fresh.map((b) => b.id),
    prev,
    pos,
    after: paras.join("\n"),
  });
  return { episode: toEpisode(episode, null), blockId: fresh[0].id };
});
