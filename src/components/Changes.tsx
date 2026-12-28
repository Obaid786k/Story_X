"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import useSWRInfinite from "swr/infinite";
import { call, messageOf, refreshEpisodes, toast, toastError, useStory, useTeam } from "@/lib/client";
import { CHANGE, clock, dayLabel, episodeName, STATUS } from "@/lib/labels";
import { trimDiff, wordDiff } from "@/lib/text";
import type { Change, Episode, Status } from "@/lib/types";
import { NoStory } from "./Home";
import { Face } from "./ui";

interface Page {
  changes: Change[];
  more: boolean;
}

export function ActivityPage() {
  const story = useStory();
  if (!story) return <NoStory />;
  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Activity</h1>
          <p>{story.title}</p>
        </div>
      </div>
      <Changes key={story.id} storyId={story.id} />
    </div>
  );
}

/** Kisne, kab, kya badla. Ek episode ka ho to wahin se purana wapas bhi laya ja sakta hai. */
export function Changes({
  storyId,
  episodeId,
  blockId,
  stamp,
  onRestored,
}: {
  storyId?: string;
  episodeId?: string;
  blockId?: string | null;
  /** Ye badle to list taazi ho jati hai. */
  stamp?: number;
  onRestored?: (episode: Episode, blockId: string | null) => void;
}) {
  const base = "/api/changes?" + new URLSearchParams({ ...(storyId && { story: storyId }), ...(episodeId && { episode: episodeId }), ...(blockId && { block: blockId }) });
  const { data, error, size, setSize, mutate, isValidating } = useSWRInfinite<Page>(
    (i, prev: Page | null) => {
      if (i === 0) return base;
      if (!prev?.more) return null;
      return `${base}&before=${encodeURIComponent(prev.changes[prev.changes.length - 1].at)}`;
    },
    (url: string) => call<Page>(url),
    { revalidateFirstPage: true },
  );
  useEffect(() => {
    if (stamp) void mutate();
  }, [stamp, mutate]);

  const days = useMemo(() => {
    const map = new Map<string, Change[]>();
    for (const c of data?.flatMap((p) => p.changes) ?? []) {
      const day = dayLabel(c.at);
      map.set(day, [...(map.get(day) ?? []), c]);
    }
    return [...map];
  }, [data]);

  if (!data) return <p className={error ? "form-error" : "loading"}>{error ? messageOf(error) : "Loading…"}</p>;
  if (!days.length)
    return (
      <div className="empty">
        <h2>No changes yet</h2>
        <p>When someone on the team changes something, both the old and new versions will appear here.</p>
      </div>
    );
  return (
    <>
      {days.map(([day, changes]) => (
        <section key={day} className="group">
          <h2>{day}</h2>
          <ul className="log">
            {changes.map((c) => (
              <Row key={c.id} change={c} inEpisode={!!episodeId} onRestored={onRestored} />
            ))}
          </ul>
        </section>
      ))}
      {data[data.length - 1].more && (
        <button type="button" className="btn" disabled={isValidating} onClick={() => setSize(size + 1)}>
          Show older changes
        </button>
      )}
    </>
  );
}

function Row({
  change: c,
  inEpisode,
  onRestored,
}: {
  change: Change;
  inEpisode: boolean;
  onRestored?: (episode: Episode, blockId: string | null) => void;
}) {
  const { who, isAdmin } = useTeam();
  const [busy, setBusy] = useState(false);
  const person = who(c.by);
  const inText = ["edit", "insert", "delete", "restore"].includes(c.type) && !!c.blockId;
  const canRestore = onRestored && (inText || (isAdmin && (c.type === "replace" || c.type === "restore")));

  const detail = useMemo(() => {
    if (c.type === "status") return `${STATUS[c.before as Status]} to ${STATUS[c.after as Status]}`;
    if (c.type === "title") return c.after || "Title cleared";
    if (c.type === "copy") return `${c.before}, Episode ${c.after}`;
    if (!inText) return null;
    return trimDiff(wordDiff(c.before, c.after)).map((p, i) =>
      p.kind === "same" ? p.text : p.kind === "add" ? <ins key={i}>{p.text}</ins> : <del key={i}>{p.text}</del>,
    );
  }, [c, inText]);

  async function restore() {
    setBusy(true);
    try {
      const result = await call<{ episode: Episode; blockId: string | null }>(`/api/changes/${c.id}/restore`, "POST");
      onRestored!(result.episode, result.blockId);
      void refreshEpisodes();
      toast("Earlier version restored");
    } catch (err) {
      toastError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <li>
      <Face person={person} />
      <div className="what">
        <b>{person.name}</b> {CHANGE[c.type]}
        <time dateTime={c.at}>{clock(c.at)}</time>
        {!inEpisode && c.episode && (
          <div className="where">
            {c.episode.removed ? (
              `${episodeName(c.episode)} (removed)`
            ) : (
              <Link href={`/read?e=${c.episodeId}${c.blockId ? `&b=${c.blockId}` : ""}`}>{episodeName(c.episode)}</Link>
            )}
          </div>
        )}
      </div>
      {detail && <div className="diff">{detail}</div>}
      {canRestore && (
        <div className="acts">
          <button type="button" className="btn plain small" disabled={busy} onClick={restore}>
            {!c.before && inText ? "Undo this addition" : !c.after && inText ? "Restore deleted paragraph" : "Restore earlier version"}
          </button>
        </div>
      )}
    </li>
  );
}
