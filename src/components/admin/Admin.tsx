"use client";

import { useSearchParams } from "next/navigation";
import { useStories, useStory, useTeam } from "@/lib/client";
import { Segments } from "../ui";
import { EpisodesAdmin } from "./EpisodesAdmin";
import { StoriesAdmin } from "./StoriesAdmin";
import { Team } from "./Team";
import { Upload } from "./Upload";

type Tab = "episodes" | "stories" | "team";

export function Admin() {
  const { isAdmin } = useTeam();
  const params = useSearchParams();
  const stories = useStories().data!.stories;
  const story = useStory() ?? stories[0];
  // Tab link me rehta hai, taaki refresh ya Back par wahi khule.
  const asked = params.get("t");
  const tab: Tab =
    asked === "episodes" || asked === "stories" || asked === "team" ? asked : stories.length ? "episodes" : "stories";
  const show = (t: Tab, s = story?.id) =>
    window.history.replaceState(null, "", "/admin?" + new URLSearchParams({ ...(s && { s }), t }));
  if (!isAdmin)
    return (
      <div className="page">
        <div className="empty">
          <h2>This page is for admins only</h2>
        </div>
      </div>
    );
  return (
    <div className="page">
      <div className="page-head">
        <h1>Admin</h1>
        <Segments<Tab>
          label="Admin sections"
          value={tab}
          onChange={(t) => show(t)}
          options={[
            { value: "episodes", label: "Episodes" },
            { value: "stories", label: "Stories" },
            { value: "team", label: "Team" },
          ]}
        />
      </div>
      {tab === "episodes" && !story && (
        <div className="empty">
          <h2>Create a story first</h2>
          <p>Episodes belong to a story.</p>
          <button type="button" className="btn main" onClick={() => show("stories")}>
            Create story
          </button>
        </div>
      )}
      {tab === "episodes" && story && (
        <>
          {stories.length > 1 && (
            <label className="field pick-story">
              <span>Which story are you working on?</span>
              <select className="input" value={story.id} onChange={(e) => show("episodes", e.target.value)}>
                {stories.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="admin-two">
            <Upload story={story} several={stories.length > 1} />
            <EpisodesAdmin key={story.id} story={story} />
          </div>
        </>
      )}
      {tab === "team" && <Team />}
      {tab === "stories" && (
        <StoriesAdmin onOpen={(id) => show("episodes", id)} />
      )}
    </div>
  );
}
