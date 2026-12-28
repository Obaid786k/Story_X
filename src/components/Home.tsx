"use client";

import { Check, ChevronLeft } from "lucide-react";
import Link from "next/link";
import { useEffect } from "react";
import { ALL_STORIES, keepOffline, messageOf, useEpisodes, useStory, useTeam } from "@/lib/client";
import { ago, episodeName, many, STATUS } from "@/lib/labels";
import { readMinutes } from "@/lib/text";
import type { EpisodeMeta, Story } from "@/lib/types";
import { fitTitle } from "./ui";

const DONE = 97;

/** Aakhri baar jo padh rahe the wahi; woh khatam ho gaya ho to uske aage wala. */
function pickNext(episodes: EpisodeMeta[]): EpisodeMeta | undefined {
  const last = episodes
    .filter((e) => e.progress)
    .sort((a, b) => b.progress!.at.localeCompare(a.progress!.at))[0];
  if (!last) return episodes[0];
  if (last.progress!.pct < DONE) return last;
  return episodes.find((e) => e.order > last.order) ?? last;
}

export function StoryPage() {
  const story = useStory();
  return story ? <Home key={story.id} story={story} /> : <NoStory />;
}

export function NoStory() {
  return (
    <div className="page">
      <div className="empty">
        <h2>Story not found</h2>
        <p>It may have been removed, or you may not have access to it.</p>
        <Link href={ALL_STORIES} className="btn main">
          View all stories
        </Link>
      </div>
    </div>
  );
}

export function PasswordHint() {
  const { me } = useTeam();
  return me.tempPassword ? (
    <div className="page">
      <div className="handover">
        <span>Your admin set this password. Choose your own.</span>
        <Link href="/me" className="btn small" style={{ justifySelf: "start" }}>
          Change password
        </Link>
      </div>
    </div>
  ) : null;
}

export function Home({ story }: { story: Story }) {
  const { data, error } = useEpisodes(story.id);
  const { me, isAdmin, who } = useTeam();
  const episodes = data?.episodes;

  useEffect(() => {
    if (!episodes) return;
    const timer = setTimeout(() => keepOffline(story.id, episodes), 2500);
    return () => clearTimeout(timer);
  }, [story.id, episodes]);

  const next = episodes && pickNext(episodes);
  const started = next?.progress && next.progress.pct < DONE && next.progress.pct > 0;

  return (
    <>
      <header className="cover">
        <div>
          <Link href={ALL_STORIES} className="all">
            <ChevronLeft size={19} /> All stories
          </Link>
          <h1 style={fitTitle(story.title)}>{story.title}</h1>
          <p className="tagline">{story.tagline}</p>
        </div>
        {next && (
          <Link href={`/read?e=${next.id}`} className="resume">
            <span className="bindi" aria-hidden>
              {next.order}
            </span>
            <span>
              <strong>{started ? "Continue reading" : episodeName(next)}</strong>
              <span className="hook">
                {started ? `${episodeName(next)}, ${next.progress!.pct}% read` : next.hook}
              </span>
            </span>
          </Link>
        )}
      </header>

      <PasswordHint />

      {error && !data && <p className="page form-error">{messageOf(error)}</p>}
      {episodes?.length === 0 && (
        <div className="page">
          <div className="empty">
            <h2>No episodes yet</h2>
            {isAdmin ? (
              <>
                <p>Upload all your story files at once. Both .txt and Word (.docx) files work.</p>
                <Link href={`/admin?s=${story.id}`} className="btn main">
                  Upload episodes
                </Link>
              </>
            ) : (
              <p>Episodes will appear here once an admin uploads them.</p>
            )}
          </div>
        </div>
      )}

      {!!episodes?.length && (
        <ul className="episodes">
          {[...episodes].reverse().map((e) => {
            const pct = e.progress?.pct ?? 0;
            const changed = e.progress && e.updatedAt > e.progress.at && e.updatedBy !== me.id;
            return (
              <li key={e.id}>
                <Link href={`/read?e=${e.id}`} className="episode">
                  <span>
                    <span className="sr">Episode </span>
                    <span className="num" style={{ display: "block" }}>
                      {e.order}
                    </span>
                    {pct > 0 && (
                      <span className="track" role="img" aria-label={`${pct}% read`}>
                        <i style={{ width: `${pct}%` }} />
                      </span>
                    )}
                  </span>
                  <span>
                    {e.title && (
                      <span className="title" style={{ display: "block" }}>
                        {e.title}
                      </span>
                    )}
                    <span className="hook">{e.hook}</span>
                    <span className="meta">
                      {changed && <span className="new">Changed since you read it</span>}
                      <span>{STATUS[e.status]}</span>
                      <span>{readMinutes(e.words)} min</span>
                      {pct >= DONE && (
                        <span style={{ display: "inline-flex", gap: 4, alignItems: "center" }}>
                          <Check size={15} /> Read
                        </span>
                      )}
                    </span>
                  </span>
                  <span className="edited">
                    <b>{who(e.updatedBy).name}</b>
                    {ago(e.updatedAt)}
                  </span>
                  <span style={{ justifySelf: "end" }}>
                    {e.openNotes > 0 && (
                      <span className="badge" title={many(e.openNotes, "open note")}>
                        <span aria-hidden>{e.openNotes}</span>
                        <span className="sr">{many(e.openNotes, "open note")}</span>
                      </span>
                    )}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
