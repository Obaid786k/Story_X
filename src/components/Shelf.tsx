"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useShelf, useStories, useTeam } from "@/lib/client";
import { APP_NAME } from "@/lib/brand";
import { ago, many } from "@/lib/labels";
import { createStory, StoryForm } from "./admin/StoriesAdmin";
import { Home, PasswordHint } from "./Home";
import { fitTitle, Sheet } from "./ui";

/** Ek hi kahani ho to seedha wahi khulti hai; zyada hon ya "All stories" dabaya ho to sabke cover. */
export function Front() {
  const stories = useStories().data!.stories;
  return useShelf() ? <Shelf /> : <Home story={stories[0]} />;
}

function Shelf() {
  const stories = useStories().data!.stories;
  const { isAdmin } = useTeam();
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const add = (
    <button type="button" className="btn" onClick={() => setCreating(true)}>
      <Plus size={19} /> New story
    </button>
  );
  return (
    <>
      <div className="page shelf-head">
        <div className="page-head">
          <h1>{stories.length ? "Stories" : APP_NAME}</h1>
          {isAdmin && stories.length > 0 && add}
        </div>
        {!stories.length && (
          <div className="empty">
            <h2>{isAdmin ? "Create your first story" : "No stories for you yet"}</h2>
            {isAdmin ? (
              <>
                <p>Name the story, then add episodes to it. You can add as many stories as you like later.</p>
                {add}
              </>
            ) : (
              <p>A story will appear here once an admin adds you to it.</p>
            )}
          </div>
        )}
      </div>
      <PasswordHint />
      <ul className="shelf">
        {stories.map((s) => (
          <li key={s.id}>
            <Link href={`/story?s=${s.id}`} className="book" data-cover={s.cover}>
              <strong style={fitTitle(s.title)}>{s.title}</strong>
              {s.tagline && <span>{s.tagline}</span>}
              <span className="book-foot">
                <span>{s.episodes ? many(s.episodes, "episode") : "No episodes yet"}</span>
                <span>{ago(s.updatedAt)}</span>
                {s.openNotes > 0 && (
                  <span className="badge" title={many(s.openNotes, "open note")}>
                    <span aria-hidden>{s.openNotes}</span>
                    <span className="sr">{many(s.openNotes, "open note")}</span>
                  </span>
                )}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {creating && (
        <Sheet title="New story" onClose={() => setCreating(false)}>
          <StoryForm
            action="Create story"
            onSave={async (form) => {
              const id = await createStory(form);
              router.push(`/admin?s=${id}`);
            }}
          />
        </Sheet>
      )}
    </>
  );
}
