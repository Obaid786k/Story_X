"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import useSWR from "swr";
import { call, messageOf, useStory, useTeam } from "@/lib/client";
import { ago, many, NOTE_KIND } from "@/lib/labels";
import type { NoteKind, NoteWithEpisode, Story } from "@/lib/types";
import { NoStory } from "./Home";
import { Face, Segments } from "./ui";

export function NotesPage() {
  const story = useStory();
  return story ? <StoryNotes key={story.id} story={story} /> : <NoStory />;
}

function StoryNotes({ story }: { story: Story }) {
  const { who } = useTeam();
  const [done, setDone] = useState<"0" | "1">("0");
  const [kind, setKind] = useState<NoteKind | null>(null);
  const { data, error } = useSWR<{ notes: NoteWithEpisode[] }>(`/api/notes?story=${story.id}&done=${done}`, (url: string) => call(url), {
    keepPreviousData: true,
  });

  const groups = useMemo(() => {
    const map = new Map<string, NoteWithEpisode[]>();
    for (const n of data?.notes ?? []) if (!kind || n.kind === kind) map.set(n.episodeId, [...(map.get(n.episodeId) ?? []), n]);
    return [...map.values()].sort((a, b) => b[0].episode.order - a[0].episode.order);
  }, [data, kind]);
  const count = (k: NoteKind) => data?.notes.filter((n) => n.kind === k).length ?? 0;

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Notes</h1>
          <p>{story.title}</p>
        </div>
        <Segments
          label="Which notes"
          value={done}
          onChange={setDone}
          options={[
            { value: "0", label: "Open" },
            { value: "1", label: "Resolved" },
          ]}
        />
      </div>
      <div className="filters" role="group" aria-label="Note type">
        {(Object.keys(NOTE_KIND) as NoteKind[]).map((k) => (
          <button
            key={k}
            type="button"
            className="chip"
            data-kind={k}
            aria-pressed={kind === k}
            onClick={() => setKind(kind === k ? null : k)}
          >
            <i className="dot" /> {NOTE_KIND[k]} {count(k)}
          </button>
        ))}
      </div>
      {!data && <p className={error ? "form-error" : "loading"}>{error ? messageOf(error) : "Loading…"}</p>}
      {data && !groups.length && (
        <div className="empty">
          <h2>{done === "1" ? "No resolved notes yet" : kind ? `No open notes: ${NOTE_KIND[kind]}` : "No open notes"}</h2>
          {done === "0" && <p>While reading an episode, select a line and add a note. The whole team will see it here.</p>}
        </div>
      )}
      {groups.map((notes) => (
        <section key={notes[0].episodeId} className="group">
          <h2>
            <b>{notes[0].episode.order}</b> {notes[0].episode.title || `Episode ${notes[0].episode.order}`}
          </h2>
          <ul className="note-rows">
            {notes.map((n) => (
              <li key={n.id}>
                <Link href={`/read?e=${n.episodeId}&n=${n.id}`} data-kind={n.kind}>
                  <span style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <Face person={who(n.by)} small />
                    <b>{who(n.by).name}</b>
                    <span className="hint">
                      {ago(n.at)}
                      {n.replies.length > 0 && <span>{many(n.replies.length, "reply", "replies")}</span>}
                    </span>
                    <b style={{ marginLeft: "auto", fontSize: 15 }}>{NOTE_KIND[n.kind]}</b>
                  </span>
                  <span className="note-text" style={{ marginTop: 0 }}>
                    {n.text}
                  </span>
                  {n.quote && (
                    <span className="episode-quote" style={{ fontFamily: "var(--serif)", color: "var(--ink-2)" }}>
                      {n.quote.length > 140 ? n.quote.slice(0, 137) + "…" : n.quote}
                    </span>
                  )}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
