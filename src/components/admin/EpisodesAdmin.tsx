"use client";

import { Trash2, Undo2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import useSWR from "swr";
import { call, refreshEpisodes, toast, toastError, useEpisodes } from "@/lib/client";
import { episodeName, isLocked, LOCKED } from "@/lib/labels";
import { onlyDigits } from "@/lib/text";
import type { EpisodeMeta, Story } from "@/lib/types";
import { Confirm } from "../ui";

export function EpisodesAdmin({ story }: { story: Story }) {
  const { data } = useEpisodes(story.id);
  const trash = useSWR(`/api/stories/${story.id}/episodes?trash=1`, (url: string) => call<{ episodes: EpisodeMeta[] }>(url));
  const [removing, setRemoving] = useState<EpisodeMeta | null>(null);

  async function run(work: () => Promise<unknown>, done: string) {
    try {
      await work();
      toast(done);
    } catch (err) {
      toastError(err);
    }
    await Promise.all([refreshEpisodes(), trash.mutate()]);
  }

  return (
    <section className="block">
      <div className="page-head">
        <h2>Episodes in {story.title}</h2>
        <Link href={`/story?s=${story.id}`} className="btn">
          Open story
        </Link>
      </div>
      {data && !data.episodes.length && <p>Uploaded episodes will appear here.</p>}
      <ul className="admin-rows">
        {data?.episodes.map((e) => (
          <Row key={e.id + e.order + e.title} episode={e} run={run} onRemove={() => setRemoving(e)} />
        ))}
      </ul>

      {!!trash.data?.episodes.length && (
        <>
          <h2 style={{ margin: "26px 0 4px", fontSize: 17 }}>Removed</h2>
          <ul className="admin-rows">
            {trash.data.episodes.map((e) => (
              <li key={e.id}>
                <span style={{ textAlign: "center", fontWeight: 600 }}>{e.order}</span>
                <span>{e.title || e.hook}</span>
                <button
                  type="button"
                  className="icon-btn"
                  aria-label={`Restore ${episodeName(e)}`}
                  title="Restore"
                  onClick={() => run(() => call(`/api/episodes/${e.id}`, "PATCH", { active: true }), "Episode restored")}
                >
                  <Undo2 size={20} />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {removing && (
        <Confirm
          title={`Remove ${episodeName(removing)}?`}
          text="The team will no longer see this episode. Its notes and history are kept, and you can restore it from here."
          action="Remove episode"
          onClose={() => setRemoving(null)}
          onYes={() => {
            const e = removing;
            setRemoving(null);
            void run(() => call(`/api/episodes/${e.id}`, "DELETE"), "Episode removed");
          }}
        />
      )}
    </section>
  );
}

function Row({
  episode: e,
  run,
  onRemove,
}: {
  episode: EpisodeMeta;
  run: (work: () => Promise<unknown>, done: string) => Promise<void>;
  onRemove: () => void;
}) {
  const [order, setOrder] = useState(String(e.order));
  const [title, setTitle] = useState(e.title);
  const enter = (ev: React.KeyboardEvent<HTMLInputElement>) => ev.key === "Enter" && ev.currentTarget.blur();
  return (
    <li>
      <input
        className="input"
        inputMode="numeric"
        aria-label={`Number of episode ${e.order}`}
        value={order}
        onChange={(ev) => setOrder(onlyDigits(ev.target.value))}
        onKeyDown={enter}
        onBlur={() => {
          if (!order) return setOrder(String(e.order));
          if (Number(order) !== e.order)
            void run(() => call(`/api/episodes/${e.id}`, "PATCH", { order: Number(order) }), "Number changed").then(() =>
              setOrder(String(e.order)),
            );
        }}
      />
      <input
        className="input"
        aria-label={`Title of episode ${e.order}`}
        placeholder={e.hook}
        maxLength={120}
        readOnly={isLocked(e.status)}
        title={isLocked(e.status) ? LOCKED : undefined}
        value={title}
        onChange={(ev) => setTitle(ev.target.value)}
        onKeyDown={enter}
        onBlur={() => {
          if (title.trim() !== e.title)
            void run(() => call(`/api/episodes/${e.id}`, "PATCH", { title }), "Title saved").then(() => setTitle(e.title));
        }}
      />
      <button type="button" className="icon-btn" aria-label={`Remove episode ${e.order}`} title="Remove" onClick={onRemove}>
        <Trash2 size={20} />
      </button>
    </li>
  );
}
