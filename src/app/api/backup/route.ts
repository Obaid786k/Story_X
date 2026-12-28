import { api } from "@/lib/server/api";
import { toChange, toNote } from "@/lib/server/episodes";

/** Sari kahaniyan, notes aur history ek JSON file me. Passwords isme nahi aate. */
export const GET = api("admin", async ({ store }) => {
  const [stories, users] = await Promise.all([
    store.stories.find({ importing: { $exists: false } }).toArray(),
    store.users.find().toArray(),
  ]);
  const madeAt = new Date().toISOString();
  const encoder = new TextEncoder();

  // Tukdon me bhejte hain taaki kahani kitni bhi badi ho, Vercel ki size limit na lage.
  async function* parts() {
    const team = users.map((u) => ({
      id: u._id,
      username: u.username,
      name: u.name,
      role: u.role,
      color: u.color,
      active: u.active,
    }));
    yield `{"version":2,"madeAt":${JSON.stringify(madeAt)},"stories":${JSON.stringify(stories.map(({ _id, ...s }) => ({ id: _id, ...s })))},"team":${JSON.stringify(team)}`;
    const lists = [
      [
        "episodes",
        store.episodes
          .find()
          .sort({ order: 1 })
          .map((e) => ({
            id: e._id,
            storyId: e.storyId,
            order: e.order,
            title: e.title,
            status: e.status,
            deleted: !e.active,
            createdAt: e.createdAt,
            updatedAt: e.updatedAt,
            updatedBy: e.updatedBy,
            notesRev: e.notesRev,
            blocks: e.blocks,
          })),
      ],
      ["notes", store.notes.find().sort({ _id: 1 }).map((n) => ({ ...toNote(n), resolvedAt: n.resolvedAt }))],
      [
        "changes",
        store.changes
          .find()
          .sort({ _id: 1 })
          .map((c) => ({ ...toChange(c), made: c.made, prev: c.prev, pos: c.pos })),
      ],
    ] as const;
    for (const [name, cursor] of lists) {
      yield `,\n"${name}":[`;
      let first = true;
      for await (const row of cursor as AsyncIterable<unknown>) {
        yield (first ? "\n" : ",\n") + JSON.stringify(row);
        first = false;
      }
      yield "]";
    }
    yield "}\n";
  }

  const source = parts();
  const stream = new ReadableStream<Uint8Array>({
    async pull(controller) {
      const { value, done } = await source.next();
      if (done) controller.close();
      else controller.enqueue(encoder.encode(value));
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="backup-${madeAt.slice(0, 10)}.json"`,
      "Cache-Control": "no-store",
    },
  });
});
