"use client";

import { Download, FileUp, Undo2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import useSWR from "swr";
import { call, messageOf, refreshEpisodes, toast, toastError, useEpisodes, useStories } from "@/lib/client";
import { COVERS, episodeName, many, newNumbers } from "@/lib/labels";
import type { Cover, Story, TeamUser } from "@/lib/types";
import { Confirm, Face, Segments, Sheet } from "../ui";
import { bringBack, readBackup, type Backup, type Restored } from "./restoreBackup";

export function StoriesAdmin({ onOpen }: { onOpen: (id: string) => void }) {
  const { data } = useStories();
  const trash = useSWR("/api/stories?trash=1", (url: string) => call<{ stories: Story[] }>(url));
  const [editing, setEditing] = useState<Story | null>(null);
  const [removing, setRemoving] = useState<Story | null>(null);
  const [copying, setCopying] = useState<Story | null>(null);
  const stories = data?.stories ?? [];

  async function run(work: () => Promise<unknown>, done: string) {
    try {
      await work();
      toast(done);
    } catch (err) {
      toastError(err);
    }
    await refreshEpisodes();
  }

  return (
    <div className="admin-two">
      <section className="block">
        <h2>All stories</h2>
        {!stories.length && <p>Stories you create will appear here.</p>}
        <ul className="story-rows">
          {stories.map((s) => (
            <li key={s.id}>
              <i className="swatch" data-cover={s.cover} aria-hidden />
              <div>
                <b>{s.title}</b>
                <small>
                  {many(s.episodes, "episode")}, {s.everyone ? "visible to the whole team" : many(s.members?.length ?? 0, "selected member")}
                </small>
                <button
                  type="button"
                  className="btn plain small"
                  style={{ minHeight: 44, marginLeft: -12 }}
                  onClick={() => setCopying(s)}
                >
                  Make a copy
                </button>
              </div>
              <button type="button" className="btn plain small" onClick={() => onOpen(s.id)}>
                Episodes
              </button>
              <button type="button" className="btn small" onClick={() => setEditing(s)}>
                Edit
              </button>
            </li>
          ))}
        </ul>
        {!!trash.data?.stories.length && (
          <>
            <h2 style={{ margin: "26px 0 4px", fontSize: 17 }}>Removed</h2>
            <ul className="story-rows">
              {trash.data.stories.map((s) => (
                <li key={s.id}>
                  <i className="swatch" data-cover={s.cover} aria-hidden />
                  <div>
                    <b>{s.title}</b>
                    <small>{many(s.episodes, "episode")}</small>
                  </div>
                  <span />
                  <button
                    type="button"
                    className="btn small"
                    onClick={() => run(() => call(`/api/stories/${s.id}`, "PATCH", { active: true }), "Story restored")}
                  >
                    <Undo2 size={17} /> Restore
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <div>
        <section className="block">
          <h2>New story</h2>
          <StoryForm
            action="Create story"
            onSave={async (form) => {
              onOpen(await createStory(form));
            }}
          />
        </section>
        <section className="block" style={{ marginTop: 16 }}>
          <h2>Backup</h2>
          <div className="stack">
            <p>All stories, notes and history in one file. Download it once a week and keep it safe.</p>
            <a className="btn" href="/api/backup" download style={{ justifySelf: "start" }}>
              <Download size={19} /> Download backup
            </a>
            <Restore />
          </div>
        </section>
      </div>

      {editing && (
        <Sheet title={editing.title} onClose={() => setEditing(null)}>
          <StoryForm
            story={editing}
            action="Save"
            onSave={async (form) => {
              await call(`/api/stories/${editing.id}`, "PATCH", form);
              await refreshEpisodes();
              toast("Story saved");
              setEditing(null);
            }}
          />
          <button
            type="button"
            className="btn plain danger"
            style={{ marginTop: 18, marginLeft: -18 }}
            onClick={() => {
              setRemoving(editing);
              setEditing(null);
            }}
          >
            Remove story
          </button>
        </Sheet>
      )}
      {copying && <CopySheet story={copying} onClose={() => setCopying(null)} />}
      {removing && (
        <Confirm
          title={`Remove “${removing.title}”?`}
          text="The team will no longer see this story or its episodes. Nothing is deleted, and you can restore it from here."
          action="Remove story"
          onClose={() => setRemoving(null)}
          onYes={() => {
            const s = removing;
            setRemoving(null);
            void run(() => call(`/api/stories/${s.id}`, "DELETE"), "Story removed");
          }}
        />
      )}
    </div>
  );
}

interface FormValue {
  title: string;
  tagline: string;
  cover: Cover;
  everyone: boolean;
  members: string[];
}

export async function createStory(form: FormValue): Promise<string> {
  const { id } = await call<{ id: string }>("/api/stories", "POST", form);
  await refreshEpisodes();
  toast("Story created. Now add episodes.");
  return id;
}

export function StoryForm({
  story,
  action,
  disabled,
  children,
  onSave,
}: {
  story?: Story;
  action: string;
  disabled?: boolean;
  /** Button se theek pehle dikhne wali cheezein. */
  children?: ReactNode;
  onSave: (form: FormValue) => Promise<void>;
}) {
  const { data: team } = useSWR("/api/users", (url: string) => call<{ users: TeamUser[] }>(url));
  const [form, setForm] = useState<FormValue>({
    title: story?.title ?? "",
    tagline: story?.tagline ?? "",
    cover: story?.cover ?? "haldi",
    everyone: story?.everyone ?? true,
    members: story?.members ?? [],
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const set = (patch: Partial<FormValue>) => setForm((f) => ({ ...f, ...patch }));
  const choices = team?.users.filter((u) => u.role === "member" && u.active) ?? [];

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await onSave(form);
    } catch (err) {
      setError(messageOf(err));
    }
    setBusy(false);
  }

  return (
    <form onSubmit={save} className="stack">
      <label className="field">
        <span>Name</span>
        <input className="input" required maxLength={60} value={form.title} onChange={(e) => set({ title: e.target.value })} />
      </label>
      <label className="field">
        <span>Tagline (optional)</span>
        <input className="input" maxLength={120} value={form.tagline} onChange={(e) => set({ tagline: e.target.value })} />
      </label>
      <div className="field">
        <span>Cover color</span>
        <div className="swatches" role="group" aria-label="Cover color">
          {(Object.keys(COVERS) as Cover[]).map((c) => (
            <button
              key={c}
              type="button"
              className="swatch"
              data-cover={c}
              aria-label={COVERS[c]}
              title={COVERS[c]}
              aria-pressed={form.cover === c}
              onClick={() => set({ cover: c })}
            />
          ))}
        </div>
      </div>
      <div className="field">
        <span>Who can see it</span>
        <Segments
          label="Who can see it"
          value={form.everyone ? "all" : "some"}
          onChange={(v) => set({ everyone: v === "all" })}
          options={[
            { value: "all", label: "Whole team" },
            { value: "some", label: "Selected people" },
          ]}
        />
        {!form.everyone && (
          <div className="checks">
            {choices.map((u) => (
              <label key={u.id}>
                <input
                  type="checkbox"
                  checked={form.members.includes(u.id)}
                  onChange={(e) =>
                    set({ members: e.target.checked ? [...form.members, u.id] : form.members.filter((m) => m !== u.id) })
                  }
                />
                <Face person={u} small /> {u.name}
              </label>
            ))}
            {!choices.length && <small>There are no members yet. Add them in the Team tab first.</small>}
          </div>
        )}
        <small>Admins can always see every story.</small>
      </div>
      {children}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn main" disabled={busy || disabled} style={{ justifySelf: "start" }}>
        {action}
      </button>
    </form>
  );
}

/** Naam 60 akshar me hi rahe: lamba ho to aakhri adhura shabd chhod dete hain. */
const nameWith = (title: string, end: string) => {
  const room = 60 - end.length;
  return (title.length > room ? title.slice(0, room + 1).replace(/\s+\S*$/, "").slice(0, room) : title) + end;
};

/** Kahani ya kuch episodes ki alag copy, nayi ya kisi doosri kahani me. picked: pehle se chuna hua episode. */
export function CopySheet({ story, picked, onClose }: { story: Story; picked?: string; onClose: () => void }) {
  const router = useRouter();
  const { data, error: failed } = useEpisodes(story.id);
  const others = useStories().data?.stories.filter((s) => s.id !== story.id) ?? [];
  const [which, setWhich] = useState<"all" | "some">(picked ? "some" : "all");
  const [chosen, setChosen] = useState<string[]>(picked ? [picked] : []);
  const [where, setWhere] = useState<"new" | "other">("new");
  const [targetId, setTargetId] = useState("");
  const [copyNotes, setCopyNotes] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const saving = useRef(false);
  const open = useRef(true);
  const here = useRef<HTMLLabelElement>(null);
  const there = useEpisodes(where === "other" && targetId ? targetId : undefined);
  useEffect(() => {
    open.current = true;
    return () => void (open.current = false);
  }, []);
  const loaded = !!data;
  useEffect(() => {
    if (loaded) here.current?.scrollIntoView({ block: "nearest" });
  }, [loaded]);

  const episodes = data?.episodes.filter((e) => which === "all" || chosen.includes(e.id)) ?? [];
  const taken = where === "new" ? [] : there.data?.episodes.map((e) => e.order);
  const numbers = taken && newNumbers(episodes.map((e) => e.order), taken);
  const same = numbers?.filter((n, i) => n === episodes[i].order) ?? [];
  const moved = numbers?.flatMap((n, i) => (n === episodes[i].order ? [] : [`${episodes[i].order} to ${n}`])) ?? [];
  const action = busy ? "Copying…" : episodes.length ? `Copy ${many(episodes.length, "episode")}` : "Copy episodes";
  const disabled = busy || !episodes.length || !numbers;

  async function save(target: FormValue | string) {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError("");
    try {
      const { id, count } = await call<{ id: string; count: number }>(`/api/stories/${story.id}/copy`, "POST", {
        episodes: episodes.map((e) => e.id),
        target,
        copyNotes,
      });
      await refreshEpisodes();
      toast(`${many(count, "episode")} copied`);
      onClose();
      router.push(`/story?s=${id}`);
    } catch (err) {
      saving.current = false;
      setBusy(false);
      void refreshEpisodes();
      // Beech me ye sheet band kar di ho to bhi pata chale.
      if (!open.current) toastError(err);
      throw err;
    }
  }

  const rest = (
    <>
      <div className="checks">
        <label>
          <input type="checkbox" checked={copyNotes} onChange={(e) => setCopyNotes(e.target.checked)} />
          Copy open notes too
        </label>
      </div>
      {!!episodes.length && numbers && (
        <div className="field">
          <span>Episode numbers in the copy</span>
          {!!same.length && <p>Staying the same: {same.join(", ")}</p>}
          {!!moved.length && <p>Already used there, so changing: {moved.join(", ")}</p>}
        </div>
      )}
    </>
  );

  return (
    <Sheet title={`Copy “${story.title}”`} onClose={onClose}>
      <div className="stack">
        <div className="field">
          <span>Which episodes</span>
          <Segments
            label="Which episodes"
            value={which}
            onChange={setWhich}
            options={[
              { value: "all", label: "All" },
              { value: "some", label: "Selected" },
            ]}
          />
          {which === "some" && (
            <div className="checks" style={{ maxHeight: 224, overflow: "auto" }}>
              {data?.episodes.map((e) => (
                <label key={e.id} ref={e.id === picked ? here : undefined}>
                  <input
                    type="checkbox"
                    style={{ flex: "none" }}
                    checked={chosen.includes(e.id)}
                    onChange={(ev) => setChosen((list) => (ev.target.checked ? [...list, e.id] : list.filter((id) => id !== e.id)))}
                  />
                  {episodeName(e)}
                </label>
              ))}
            </div>
          )}
          {!data && <small>{failed ? messageOf(failed) : "Loading…"}</small>}
          {data && !episodes.length && (
            <small>{data.episodes.length ? "Choose at least one episode." : "This story has no episodes yet."}</small>
          )}
        </div>
        <div className="field">
          <span>Copy to</span>
          <Segments
            label="Copy to"
            value={where}
            onChange={setWhere}
            options={[
              { value: "new", label: "New story" },
              { value: "other", label: "Another story" },
            ]}
          />
        </div>
        {/* Chhupa rehta hai par hatta nahi, taaki likha hua naam na khoye. */}
        <div hidden={where !== "new"}>
          <StoryForm story={{ ...story, title: nameWith(story.title, " (copy)") }} action={action} disabled={disabled} onSave={save}>
            {where === "new" && rest}
          </StoryForm>
        </div>
        {where === "other" && !others.length && <p>There is no other story yet. Choose “New story”.</p>}
        {where === "other" && !!others.length && (
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              save(targetId).catch((err) => setError(messageOf(err)));
            }}
          >
            <label className="field">
              <span>Story</span>
              <select
                className="input"
                required
                // Lamba naam chunne par box phone ki screen se bahar na jaye.
                style={{ width: 0, minWidth: "100%" }}
                value={targetId}
                onChange={(e) => {
                  setTargetId(e.target.value);
                  setError("");
                }}
              >
                <option value="">Choose a story</option>
                {others.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title}
                  </option>
                ))}
              </select>
            </label>
            {targetId && !there.data && <small>{there.error ? messageOf(there.error) : "Loading…"}</small>}
            {rest}
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}
            <button type="submit" className="btn main" disabled={disabled} style={{ justifySelf: "start" }}>
              {action}
            </button>
          </form>
        )}
      </div>
    </Sheet>
  );
}

/** Backup ki file se kahaniyan wapas lana. Har kahani nayi ban kar aati hai, maujooda kisi ko nahi chhedti. */
function Restore() {
  const input = useRef<HTMLInputElement>(null);
  const [backup, setBackup] = useState<Backup | null>(null);
  const [chosen, setChosen] = useState<number[]>([]);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [restored, setRestored] = useState<Restored[]>([]);
  const running = useRef(false);
  const open = useRef(true);
  useEffect(() => {
    open.current = true;
    return () => void (open.current = false);
  }, []);

  async function choose(file: File | undefined) {
    if (!file) return;
    setBackup(null);
    setChosen([]);
    setRestored([]);
    setError("");
    setBusy("Reading the file…");
    try {
      setBackup(await readBackup(file));
    } catch (err) {
      setError((err as Error).message);
    }
    setBusy("");
  }

  async function run(from: Backup) {
    if (running.current) return;
    running.current = true;
    setError("");
    setRestored([]);
    let left = chosen;
    for (const i of chosen) {
      const item = from.items[i];
      const title = nameWith(item.story.title, ` (backup ${from.date})`);
      const name = `“${item.story.title}”`;
      setBusy(`Restoring ${name}…`);
      try {
        const result = await bringBack(from, item, title, (n, total) => setBusy(`Restoring ${name}: ${n} of ${total}`));
        setRestored((list) => [...list, result]);
        left = left.filter((x) => x !== i);
      } catch (err) {
        const message = `Could not restore ${name}: ${messageOf(err)} No one will see the unfinished part, and your existing stories are unchanged.`;
        setError(message);
        if (!open.current) toast(message, { bad: true });
        break;
      }
    }
    await refreshEpisodes();
    const count = chosen.length - left.length;
    if (count) toast(count === 1 ? "Story restored" : `${count} stories restored`);
    setChosen(left);
    if (!left.length) setBackup(null);
    setBusy("");
    running.current = false;
  }

  return (
    <>
      <button
        type="button"
        className="btn"
        style={{ justifySelf: "start" }}
        disabled={!!busy}
        onClick={() => input.current?.click()}
      >
        <FileUp size={19} /> Restore from backup
      </button>
      <input
        ref={input}
        type="file"
        hidden
        accept=".json,application/json"
        onChange={(e) => {
          void choose(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
      {backup && (
        <div className="field">
          <span>What should be restored from the {backup.date} backup?</span>
          {backup.old && (
            <p>This is an older backup. Stories, episodes and notes will be restored, but the change history will not.</p>
          )}
          <div className="checks">
            {backup.items.map((item, i) => (
              <label key={i}>
                <input
                  type="checkbox"
                  style={{ flex: "none" }}
                  disabled={!!busy}
                  checked={chosen.includes(i)}
                  onChange={(e) => setChosen((list) => (e.target.checked ? [...list, i] : list.filter((x) => x !== i)))}
                />
                <span style={{ minWidth: 0, overflowWrap: "anywhere" }}>
                  <b>{item.story.title}</b>
                  <small style={{ display: "block" }}>
                    {many(item.episodes.length, "episode")}, {many(item.notes.length, "note")}
                    {item.deleted > 0 && `, ${many(item.deleted, "removed episode")} will be skipped`}
                    {item.story.active === false && ", this story had been removed"}
                  </small>
                </span>
              </label>
            ))}
          </div>
          <small>Each story is restored as a new story. Your existing stories will not change.</small>
        </div>
      )}
      {backup && (
        <button
          type="button"
          className="btn main"
          style={{ justifySelf: "start" }}
          disabled={!!busy || !chosen.length}
          onClick={() => void run(backup)}
        >
          {chosen.length < 2 ? "Restore story" : `Restore ${chosen.length} stories`}
        </button>
      )}
      {busy && <p role="status">{busy}</p>}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {restored.map((r) => (
        <div key={r.id} className="field" style={{ overflowWrap: "anywhere" }}>
          <span>“{r.title}” restored</span>
          <p>
            Restored: {many(r.episodes, "episode")}, {many(r.notes, "note")}{!r.old && `, ${many(r.changes, "history entry", "history entries")}`}.
          </p>
          {r.old && <p>The history was not restored, because this is an older backup.</p>}
          {r.deleted > 0 && <p>Skipped: {many(r.deleted, "removed episode")}, with their notes and history.</p>}
          {r.bigNotes > 0 && <p>Skipped because of size: {many(r.bigNotes, "note")}.</p>}
          {r.bigChanges > 0 && <p>Skipped because of size: {many(r.bigChanges, "history entry", "history entries")}.</p>}
          {r.adminOnly && <p>The members who could see this story were not found in this team. For now, only admins can see it.</p>}
          <Link href={`/story?s=${r.id}`} className="btn" style={{ justifySelf: "start" }}>
            Open story
          </Link>
        </div>
      ))}
    </>
  );
}
