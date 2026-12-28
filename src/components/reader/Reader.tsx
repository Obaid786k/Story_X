"use client";

import {
  ALargeSmall,
  BookOpen,
  ChevronLeft,
  Copy,
  CopyPlus,
  Download,
  EllipsisVertical,
  History,
  List,
  Lock,
  MessageSquarePlus,
  MessageSquareText,
  PencilLine,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  call,
  copyText,
  downloadText,
  Failure,
  messageOf,
  refreshEpisodes,
  rememberStory,
  toast,
  toastError,
  useDevice,
  useEpisode,
  useEpisodes,
  useNotes,
  useOnline,
  useStories,
  useTeam,
} from "@/lib/client";
import { APP_NAME } from "@/lib/brand";
import { episodeName, isLocked, LOCKED, many, STATUS } from "@/lib/labels";
import { readMinutes } from "@/lib/text";
import type { Block, Episode, EpisodeMeta, Live, Note, Status } from "@/lib/types";
import { CopySheet } from "../admin/StoriesAdmin";
import { Changes } from "../Changes";
import { Face, Segments, Sheet } from "../ui";
import { BlockEditor } from "./BlockEditor";
import { useHidingBars, useLive, useProgress, useTextSelection } from "./hooks";
import type { Anchor } from "./marks";
import { Margin, NoteCard, NoteComposer, type MarginItem } from "./Notes";
import { Paragraph } from "./Paragraph";
import { TextSettings } from "./TextSettings";

type Mode = "read" | "edit";
type Panel = "notes" | "history" | null;

export function ReadPage() {
  const id = useSearchParams().get("e");
  const { data: episode } = useEpisode(id);
  const storyId = episode?.storyId;
  const { data } = useEpisodes(storyId);
  useEffect(() => {
    if (storyId) rememberStory(storyId);
  }, [storyId]);
  if (!id)
    return (
      <main className="page">
        <div className="empty">
          <h2>Which episode do you want to read?</h2>
          <Link href="/" className="btn main">
            View all episodes
          </Link>
        </div>
      </main>
    );
  return <Reader key={id} id={id} list={data?.episodes ?? []} />;
}

const rememberMode = (mode?: Mode): Mode => {
  try {
    if (mode) sessionStorage.setItem("mode", mode);
    return sessionStorage.getItem("mode") === "edit" ? "edit" : "read";
  } catch {
    return mode ?? "read";
  }
};

const scrollToBlock = (id: string, block: ScrollLogicalPosition = "center") =>
  document.querySelector(`.story [data-block="${CSS.escape(id)}"]`)?.scrollIntoView({ block });

function Reader({ id, list }: { id: string; list: EpisodeMeta[] }) {
  const params = useSearchParams();
  const router = useRouter();
  const device = useDevice();
  const online = useOnline();
  const { isAdmin } = useTeam();
  const { data: episode, error, mutate: mutateEpisode } = useEpisode(id);
  const { data: noteData, mutate: mutateNotes } = useNotes(id);

  const wantNote = params.get("n");
  const wantBlock = params.get("b");
  const [mode, setModeState] = useState<Mode>(() => (wantNote ? "edit" : rememberMode()));
  const [selected, setSelected] = useState<string | null>(null);
  /** block: jise badal rahe hain (null = naya). after: naya kiske neeche (null = sabse upar). */
  const [editing, setEditing] = useState<{ block: Block | null; after: string | null; pos: number } | null>(null);
  const [compose, setCompose] = useState<Anchor | null>(null);
  const [panel, setPanel] = useState<Panel>(() =>
    device === "laptop" && (wantNote || rememberMode() === "edit") ? "notes" : null,
  );
  const [historyOf, setHistoryOf] = useState<string | null>(null);
  const [activeNote, setActiveNote] = useState<string | null>(wantNote);
  /** Mobile: ek paragraph ke notes ki sheet. */
  const [noteSheet, setNoteSheet] = useState<string | null>(null);
  const [showDone, setShowDone] = useState(false);
  const [sheet, setSheet] = useState<"text" | "more" | "list" | "copy" | null>(null);

  const laptop = device === "laptop";
  const mobile = device === "mobile";
  const blocks = episode?.blocks;
  const notes = noteData?.notes;
  /** Final episode: note aur itihaas chalte hain, text nahi badalta. */
  const locked = !!episode && isLocked(episode.status);

  /* ---------- Taaza rakhna ---------- */

  const seenNotes = useRef<number | null>(null);
  const onLive = (live: Live) => {
    if (episode && live.rev !== episode.rev) void mutateEpisode();
    if (seenNotes.current === null) seenNotes.current = episode?.notesRev ?? null;
    if (live.notesRev !== seenNotes.current) {
      seenNotes.current = live.notesRev;
      void mutateNotes();
    }
  };
  const people = useLive(id, { blockId: editing ? (editing.block?.id ?? editing.after) : selected, editing: !!editing }, onLive, () => {
    toast("This episode was removed, or you no longer have access to it. Nothing can be saved here.", { bad: true });
    void refreshEpisodes();
  });

  const applyEpisode = useCallback(
    (next: Episode) => {
      void mutateEpisode((old) => ({ ...next, progress: old?.progress ?? null }), { revalidate: false });
      void refreshEpisodes();
    },
    [mutateEpisode],
  );
  const notesChanged = () => {
    void mutateNotes();
    void refreshEpisodes();
  };

  /* ---------- Kaam ---------- */

  function setMode(next: Mode) {
    rememberMode(next);
    setModeState(next);
    setSelected(null);
    setCompose(null);
    if (next === "read") {
      setPanel(null);
      setActiveNote(null);
    } else if (laptop) setPanel("notes");
  }
  const needNet = () => {
    if (online) return true;
    toast("You are offline. You can make changes when you are connected.", { bad: true });
    return false;
  };
  const editBlock = (blockId: string) => {
    const at = blocks?.findIndex((b) => b.id === blockId) ?? -1;
    if (!blocks || at < 0 || locked || !needNet()) return;
    setSelected(blockId);
    setCompose(null);
    setEditing({ block: blocks[at], after: blocks[at - 1]?.id ?? null, pos: at });
  };
  const addAfter = (after: string | null) => {
    if (!needNet()) return;
    setSelected(after);
    setEditing({ block: null, after, pos: (blocks?.findIndex((b) => b.id === after) ?? -1) + 1 });
  };
  const startNote = (anchor: Anchor) => {
    if (!needNet()) return;
    setSelected(anchor.blockId);
    setActiveNote(null);
    setCompose(anchor);
    if (!mobile) setPanel("notes");
  };
  const closeCompose = () => {
    setCompose(null);
    if (mode === "read") setSelected(null);
  };
  const openHistory = (blockId: string | null) => {
    setHistoryOf(blockId);
    setPanel("history");
  };
  async function removeBlock(block: Block) {
    if (!needNet()) return;
    try {
      const { episode: next, changeId } = await call<{ episode: Episode; changeId: string }>(
        `/api/episodes/${id}/blocks/${block.id}`,
        "DELETE",
        { rev: block.rev },
      );
      applyEpisode(next);
      setSelected(null);
      toast("Paragraph deleted", {
        action: {
          label: "Undo",
          run: () =>
            void call<{ episode: Episode }>(`/api/changes/${changeId}/restore`, "POST")
              .then((r) => {
                applyEpisode(r.episode);
                setSelected(block.id);
              })
              .catch(toastError),
        },
      });
    } catch (err) {
      toastError(err);
      void mutateEpisode();
    }
  }
  const openNote = useCallback(
    (note: Note) => {
      setSelected(note.blockId);
      setActiveNote(note.id);
      setCompose(null);
      if (mobile) setNoteSheet(note.blockId);
      else setPanel("notes");
    },
    [mobile],
  );

  /* ---------- Hisaab ---------- */

  const openNotes = useMemo(() => notes?.filter((n) => !n.resolved) ?? [], [notes]);
  const doneCount = (notes?.length ?? 0) - openNotes.length;
  const byBlock = useMemo(() => {
    const map = new Map<string, Note[]>();
    for (const n of openNotes) map.set(n.blockId, [...(map.get(n.blockId) ?? []), n]);
    return map;
  }, [openNotes]);
  const blockById = useMemo(() => new Map(blocks?.map((b) => [b.id, b])), [blocks]);
  const sortedNotes = useMemo(() => {
    const at = new Map(blocks?.map((b, i) => [b.id, i]));
    const place = (n: Note) => at.get(n.blockId) ?? Infinity;
    return (notes ?? [])
      .filter((n) => showDone || !n.resolved || n.id === activeNote)
      .sort((a, b) => place(a) - place(b) || a.start - b.start || a.at.localeCompare(b.at));
  }, [notes, blocks, showDone, activeNote]);

  const index = list.findIndex((e) => e.id === id);
  const prev = list[index - 1];
  const next = index >= 0 ? list[index + 1] : undefined;
  const picked = blocks?.find((b) => b.id === selected);
  /** Note ya badlav se aaye ho to "wapas" usi list par le jaye. */
  const at = episode ? `?s=${episode.storyId}` : "";
  const back = wantNote
    ? { href: "/notes" + at, label: "Notes" }
    : wantBlock
      ? { href: "/activity" + at, label: "Activity" }
      : { href: "/story" + at, label: "Story" };

  /* ---------- Shuru me sahi jagah par ---------- */

  const stories = useStories().data!.stories;
  const story = stories.find((s) => s.id === episode?.storyId);
  const storyTitle = story?.title ?? APP_NAME;
  const listed = list[index]?.progress ?? null;
  const landed = useRef(false);
  useEffect(() => {
    if (!blocks || landed.current) return;
    if (wantNote) {
      if (!notes) return;
      landed.current = true;
      const note = notes.find((n) => n.id === wantNote);
      if (!note) return void toast("This note no longer exists.");
      openNote(note);
      if (blocks.some((b) => b.id === note.blockId)) scrollToBlock(note.blockId);
      else setTimeout(() => document.querySelector(".note[data-open]")?.scrollIntoView({ block: "center" }), 100);
    } else if (wantBlock) {
      landed.current = true;
      if (!blocks.some((b) => b.id === wantBlock)) return void toast("This paragraph is no longer in the episode.");
      setSelected(wantBlock);
      requestAnimationFrame(() => scrollToBlock(wantBlock));
    } else {
      landed.current = true;
      // Ghar wali list ka progress aksar zyada taaza hota hai.
      const p = [episode.progress, listed].filter((x) => !!x).sort((x, y) => y.at.localeCompare(x.at))[0];
      if (p?.blockId && p.pct > 2 && p.pct < 97 && window.scrollY < 40) {
        scrollToBlock(p.blockId, "start");
        toast("Resumed where you left off", { action: { label: "Start from the top", run: () => scrollTo({ top: 0 }) } });
      } else window.scrollTo(0, 0);
    }
  }, [blocks, notes, episode, listed, wantNote, wantBlock, openNote]);

  useEffect(() => {
    if (episode) document.title = `${episodeName(episode)} | ${storyTitle}`;
  }, [episode, storyTitle]);

  // Tablet ka panel lamba ho sakta hai: khula hua note ya naya note box saamne aa jaye.
  useEffect(() => {
    if (device !== "tablet" || panel !== "notes" || !(activeNote || compose)) return;
    const target = compose ? ".drawer .composer" : ".drawer .note[data-open]";
    const frame = requestAnimationFrame(() => document.querySelector(target)?.scrollIntoView({ block: "nearest" }));
    return () => cancelAnimationFrame(frame);
  }, [device, panel, activeNote, compose]);

  const bar = useProgress(id, !!blocks, mode === "read");
  const [barsHidden, toggleBars] = useHidingBars(mobile && mode === "read");
  const [selection, clearSelection] = useTextSelection(!!blocks && !editing);

  /* ---------- Click aur keyboard ---------- */

  function onStoryClick(e: React.MouseEvent) {
    if (e.detail > 1) return; // double click ka doosra hissa
    const target = e.target as HTMLElement;
    if (!window.getSelection()?.isCollapsed) return;
    const noteId = target.closest<HTMLElement>("[data-note]")?.dataset.note;
    const markerOf = target.closest<HTMLElement>("[data-marker]")?.dataset.marker;
    const note = noteId ? openNotes.find((n) => n.id === noteId) : markerOf && byBlock.get(markerOf)?.[0];
    if (note) return openNote(note);
    if (mode === "read") {
      setSelected(null);
      setActiveNote(null);
      if (mobile) toggleBars();
      return;
    }
    if (target.closest("button, textarea, .write")) return;
    const blockId = target.closest<HTMLElement>("[data-block]")?.dataset.block ?? null;
    setSelected(blockId === selected ? null : blockId);
    if (blockId !== selected) setActiveNote(null);
  }

  const keys = useRef<(e: KeyboardEvent) => void>(() => {});
  keys.current = (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || editing || sheet || !blocks) return;
    const el = e.target as HTMLElement;
    if (el.closest("input, textarea, select, dialog")) return;
    if (e.key === "Escape") {
      setSelected(null);
      setCompose(null);
      setActiveNote(null);
      return;
    }
    if (mode !== "edit") return;
    const focused = el.closest<HTMLElement>("p[data-text]")?.dataset.text;
    const current = focused ?? selected;
    if (e.code === "KeyJ" || e.code === "KeyK") {
      const at = blocks.findIndex((b) => b.id === current);
      const to = blocks[Math.min(blocks.length - 1, Math.max(0, at + (e.code === "KeyJ" ? 1 : -1)))];
      setSelected(to.id);
      document.querySelector<HTMLElement>(`p[data-text="${to.id}"]`)?.focus({ preventScroll: true });
      scrollToBlock(to.id, "nearest");
    } else if (current && (e.code === "KeyE" || (e.key === "Enter" && focused))) {
      e.preventDefault();
      editBlock(current);
    } else if (current && e.code === "KeyN") {
      e.preventDefault();
      startNote({ blockId: current, quote: "", start: 0 });
    }
  };
  useEffect(() => {
    const on = (e: KeyboardEvent) => keys.current(e);
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);

  /* ---------- Screen ---------- */

  if (error && !episode)
    return (
      <main className="page">
        <div className="empty">
          <h2>Could not open this episode</h2>
          <p>{messageOf(error)}</p>
          <Link href="/" className="btn main">
            View all episodes
          </Link>
        </div>
      </main>
    );

  const meta = list[index];
  const order = episode?.order ?? meta?.order;
  const fullText = () => blocks!.map((b) => b.text).join("\n\n");

  const actions = picked && (
    <>
      {!locked && (
        <button type="button" onClick={() => editBlock(picked.id)}>
          <PencilLine size={19} />
          Edit
        </button>
      )}
      <button type="button" onClick={() => startNote({ blockId: picked.id, quote: "", start: 0 })}>
        <MessageSquarePlus size={19} />
        Note
      </button>
      {!locked && (
        <button type="button" onClick={() => addAfter(picked.id)}>
          <Plus size={19} />
          Add below
        </button>
      )}
      <button type="button" onClick={() => openHistory(picked.id)}>
        <History size={19} />
        History
      </button>
      {!locked && (
        <button type="button" onClick={() => removeBlock(picked)}>
          <Trash2 size={19} />
          Delete
        </button>
      )}
    </>
  );

  const editor = editing && blocks && (
    <BlockEditor
      key={editing.block?.id ?? `new:${editing.after}`}
      episodeId={id}
      // Is beech kisi ne ye paragraph hata diya ho to bhi editor khula rahe, warna likha hua gayab ho jata.
      block={editing.block && (blockById.get(editing.block.id) ?? editing.block)}
      after={editing.after}
      pos={editing.pos}
      full={mobile}
      context={blockById.get(editing.after ?? "")?.text}
      onSaved={(nextEpisode, blockId) => {
        applyEpisode(nextEpisode);
        void mutateNotes();
        setEditing(null);
        setSelected(blockId || null);
        toast("Paragraph saved");
      }}
      onClose={(refresh) => {
        setEditing(null);
        if (refresh) void mutateEpisode();
      }}
    />
  );
  /** Editor kis paragraph ki jagah ya uske neeche dikhega; null = sabse upar. */
  const editorIn = editing?.block && blockById.has(editing.block.id) ? editing.block.id : null;
  const editorAfter = editing && !editorIn && blockById.has(editing.after ?? "") ? editing.after : null;

  const composer = compose && (
    <NoteComposer
      key={compose.blockId + compose.start + compose.quote}
      episodeId={id}
      anchor={compose}
      onClose={closeCompose}
      onSaved={(note) => {
        closeCompose();
        setActiveNote(mobile ? null : note.id);
        void mutateNotes((old) => ({ notes: [...(old?.notes ?? []), note] }), { revalidate: false });
        void refreshEpisodes();
        toast("Note added");
      }}
    />
  );

  const card = (note: Note, showQuote: boolean) => (
    <NoteCard
      key={note.id}
      note={note}
      block={blockById.get(note.blockId)}
      open={note.id === activeNote}
      showQuote={showQuote}
      onOpen={() => {
        if (activeNote === note.id) return;
        setActiveNote(note.id);
        setSelected(note.blockId);
        if (device === "tablet") scrollToBlock(note.blockId);
      }}
      onGo={() => {
        setNoteSheet(null);
        if (mobile) setPanel(null);
        setSelected(note.blockId);
        requestAnimationFrame(() => scrollToBlock(note.blockId));
      }}
      onChanged={notesChanged}
    />
  );

  const doneToggle = doneCount > 0 && (
    <button type="button" className="chip" aria-pressed={showDone} onClick={() => setShowDone(!showDone)}>
      Resolved {doneCount}
    </button>
  );
  const noNotes = <p className="hint">Select any line in the story, then choose “Add note”.</p>;
  const notesList = (
    <>
      {doneToggle}
      {sortedNotes.map((n) => card(n, true))}
      {!sortedNotes.length && !compose && noNotes}
    </>
  );
  const history = (
    <>
      {historyOf && (
        <button type="button" className="chip" onClick={() => setHistoryOf(null)}>
          One paragraph only <X size={16} aria-label="Clear, show the whole episode" />
        </button>
      )}
      <Changes
        episodeId={id}
        blockId={historyOf}
        stamp={episode?.rev}
        onRestored={
          locked
            ? undefined
            : (nextEpisode, blockId) => {
                applyEpisode(nextEpisode);
                notesChanged();
                setSelected(blockId);
                if (mobile) setPanel(null);
                if (blockId) requestAnimationFrame(() => scrollToBlock(blockId));
              }
        }
      />
    </>
  );

  const togglePanel = (which: "notes" | "history") => {
    if (which === "history") setHistoryOf(null);
    if (which === "notes") setCompose(null);
    // Laptop par itihaas band karo to edit karte waqt notes wapas aa jayein.
    const rest = laptop && mode === "edit" && which === "history" ? "notes" : null;
    setPanel(panel === which ? rest : which);
  };
  const laptopNotes = laptop && panel === "notes";

  return (
    <div className="reader" data-mode={mode} data-bars={barsHidden ? "off" : "on"} data-panel={panel ?? undefined}>
      {laptop && (
        <nav className="index" aria-label="Episodes">
          <Link href={back.href} className="index-home">
            <ChevronLeft size={20} /> {back.label}
          </Link>
          <EpisodeIndex list={list} id={id} />
        </nav>
      )}

      <header className="top">
        {!laptop && (
          <Link href={back.href} className="icon-btn" aria-label={`Back to ${back.label}`}>
            <ChevronLeft size={26} />
          </Link>
        )}
        <button type="button" className="where" onClick={() => setSheet("list")} disabled={laptop}>
          {order ? `Episode ${order}` : "Episode"}
          {!laptop && <List size={18} />}
        </button>
        {!mobile && <ModeSwitch mode={mode} setMode={setMode} />}
        <div className="people">
          {people.slice(0, mobile ? 2 : 4).map((p) => (
            <Face key={p.id} person={p} small />
          ))}
          {people.length > 0 && <span className="sr">Here now: {people.map((p) => p.name).join(", ")}</span>}
        </div>
        <button type="button" className="icon-btn" onClick={() => setSheet("text")} aria-label="Text and theme">
          <ALargeSmall size={24} />
        </button>
        {!mobile && (
          <>
            <button
              type="button"
              className="icon-btn"
              aria-pressed={panel === "notes"}
              onClick={() => togglePanel("notes")}
              aria-label={`Notes, ${openNotes.length} open`}
              title="Notes"
            >
              <MessageSquareText size={21} />
              {openNotes.length > 0 && <span className="badge">{openNotes.length}</span>}
            </button>
            <button
              type="button"
              className="icon-btn"
              aria-pressed={panel === "history"}
              onClick={() => togglePanel("history")}
              aria-label="History"
              title="History"
            >
              <History size={21} />
            </button>
          </>
        )}
        <button type="button" className="icon-btn" onClick={() => setSheet("more")} aria-label="More options">
          <EllipsisVertical size={22} />
        </button>
        <div className="progress" ref={bar} aria-hidden />
      </header>

      <main className="desk">
        <div className="leaf">
          {!episode || !blocks ? (
            <p className="loading">Opening episode…</p>
          ) : (
            <>
              <EpisodeHead episode={episode} editable={mode === "edit" && online} onSaved={() => { void mutateEpisode(); void refreshEpisodes(); }} />
              <article className="story" onClick={onStoryClick} onDoubleClick={(e) => {
                const blockId = (e.target as HTMLElement).closest<HTMLElement>("p[data-text]")?.dataset.text;
                if (mode === "edit" && laptop && blockId && !locked) {
                  window.getSelection()?.removeAllRanges();
                  clearSelection();
                  editBlock(blockId);
                }
              }}>
                {mode === "edit" && !editing && !locked && (
                  <button type="button" className="add-top" onClick={() => addAfter(null)}>
                    <Plus size={17} /> Add paragraph at the top
                  </button>
                )}
                {!mobile && !editorIn && !editorAfter && editor}
                {blocks.map((b) => {
                  const isEditing = editorIn === b.id;
                  return (
                    <div key={b.id} className="slot">
                      {isEditing && !mobile ? (
                        editor
                      ) : (
                        <Paragraph
                          block={b}
                          notes={byBlock.get(b.id)}
                          selected={selected === b.id}
                          editable={mode === "edit"}
                          active={activeNote}
                          person={people.find((p) => p.editing && p.blockId === b.id)}
                        />
                      )}
                      {!mobile && mode === "edit" && selected === b.id && !editing && <div className="strip">{actions}</div>}
                      {!mobile && editorAfter === b.id && editor}
                    </div>
                  );
                })}
              </article>
              {mobile && editor}
              <nav className="turn" aria-label="Next and previous episode">
                {next ? (
                  <Link href={`/read?e=${next.id}`} className="resume">
                    <span className="bindi" aria-hidden>{next.order}</span>
                    <span>
                      <strong>Next episode</strong>
                      <span className="hook">{next.title || next.hook}</span>
                    </span>
                  </Link>
                ) : (
                  <p lang="hi">अभी तक की कहानी यहीं तक है।</p>
                )}
                {prev && (
                  <Link href={`/read?e=${prev.id}`} className="btn plain small">
                    <ChevronLeft size={18} /> Episode {prev.order}
                  </Link>
                )}
              </nav>
            </>
          )}
        </div>

        {laptop && panel === "history" && <aside className="pane">{history}</aside>}
        {laptopNotes && blocks && (
          <aside className="pane marginal" aria-label="Notes">
            {doneToggle}
            {!sortedNotes.length && !compose && noNotes}
            <Margin
              active={compose ? "compose" : activeNote}
              redraw={editing}
              items={buildMargin(sortedNotes, compose, blocks, card, composer)}
            />
          </aside>
        )}
      </main>

      {device === "tablet" && panel && (
        <aside className="drawer" aria-label={panel === "notes" ? "Notes" : "History"}>
          <header>
            <h2>{panel === "notes" ? "Notes" : "History"}</h2>
            <button type="button" className="icon-btn" onClick={() => { setPanel(null); setCompose(null); }} aria-label="Close">
              <X size={22} />
            </button>
          </header>
          <div>
            {panel === "notes" ? (
              <>
                {composer}
                {notesList}
              </>
            ) : (
              history
            )}
          </div>
        </aside>
      )}

      {mobile && (
        <div className="dock">
          {mode === "edit" && picked ? (
            <div className="strip">
              {actions}
              <button type="button" onClick={() => setSelected(null)}>
                <X size={19} />
                Close
              </button>
            </div>
          ) : (
            <>
              <ModeSwitch mode={mode} setMode={setMode} />
              <button type="button" className="btn" onClick={() => setPanel("notes")}>
                <MessageSquareText size={19} /> Notes
                {openNotes.length > 0 && <span className="badge">{openNotes.length}</span>}
              </button>
            </>
          )}
        </div>
      )}

      {selection && (
        <div
          className="picked"
          style={
            mobile
              ? undefined
              : {
                  position: "absolute",
                  top: selection.rect.top + window.scrollY - 54,
                  left: Math.max(12, Math.min(innerWidth - 270, selection.rect.left + selection.rect.width / 2 - 130)),
                }
          }
          onPointerDown={(e) => e.preventDefault()}
        >
          <button
            type="button"
            onClick={() => {
              const { blockId, quote, start } = selection;
              window.getSelection()?.removeAllRanges();
              clearSelection();
              startNote({ blockId, quote, start });
            }}
          >
            <MessageSquarePlus size={18} /> Add note
          </button>
          <button
            type="button"
            onClick={() => {
              void copyText(selection.quote, "Text copied");
              clearSelection();
            }}
          >
            <Copy size={17} /> Copy
          </button>
        </div>
      )}

      {/* ---------- Mobile ki sheets ---------- */}
      {mobile && compose && (
        <Sheet title="New note" onClose={closeCompose}>
          {composer}
        </Sheet>
      )}
      {mobile && noteSheet && (
        <Sheet title="Notes" onClose={() => { setNoteSheet(null); setActiveNote(null); if (mode === "read") setSelected(null); }}>
          <div className="notes">
            {sortedNotes.filter((n) => n.blockId === noteSheet).map((n) => card(n, true))}
          </div>
        </Sheet>
      )}
      {mobile && panel && !noteSheet && (
        <Sheet title={panel === "notes" ? "Notes on this episode" : "History"} onClose={() => { setPanel(null); setActiveNote(null); }}>
          <div className="notes">{panel === "notes" ? notesList : history}</div>
        </Sheet>
      )}

      {sheet === "text" && (
        <Sheet title="Reading settings" onClose={() => setSheet(null)}>
          <TextSettings />
        </Sheet>
      )}
      {sheet === "list" && (
        <Sheet title="Episodes" onClose={() => setSheet(null)}>
          <EpisodeIndex list={list} id={id} onPick={() => setSheet(null)} />
        </Sheet>
      )}
      {sheet === "more" && episode && (
        <Sheet title={episodeName(episode)} onClose={() => setSheet(null)}>
          <div className="menu">
            <button type="button" onClick={() => { setSheet(null); openHistory(null); }}>
              <History size={21} /> View history
            </button>
            <button type="button" onClick={() => { setSheet(null); void copyText(fullText(), "Episode copied"); }}>
              <Copy size={20} /> Copy full episode
            </button>
            <button type="button" onClick={() => { setSheet(null); downloadText(`Episode ${episode.order}.txt`, fullText()); }}>
              <Download size={21} /> Download as .txt
            </button>
            {locked && isAdmin && story && (
              <button type="button" onClick={() => needNet() && setSheet("copy")}>
                <CopyPlus size={20} /> Make a copy
              </button>
            )}
            <button type="button" onClick={() => { setSheet(null); router.push(`/story?s=${episode.storyId}`); }}>
              <BookOpen size={21} /> All episodes
            </button>
          </div>
        </Sheet>
      )}
      {sheet === "copy" && story && <CopySheet story={story} picked={id} onClose={() => setSheet(null)} />}
    </div>
  );
}

function buildMargin(
  notes: Note[],
  compose: Anchor | null,
  blocks: Block[],
  card: (note: Note, showQuote: boolean) => React.ReactNode,
  composer: React.ReactNode,
): MarginItem[] {
  const items: MarginItem[] = notes.map((n) => ({ key: n.id, blockId: n.blockId, node: card(n, false) }));
  if (compose) {
    const at = new Map(blocks.map((b, i) => [b.id, i]));
    const mine = at.get(compose.blockId) ?? 0;
    const before = items.findIndex((i) => (at.get(i.blockId) ?? Infinity) >= mine);
    items.splice(before < 0 ? items.length : before, 0, { key: "compose", blockId: compose.blockId, node: composer });
  }
  return items;
}

function ModeSwitch({ mode, setMode }: { mode: Mode; setMode: (mode: Mode) => void }) {
  return (
    <Segments<Mode>
      label="Read or edit"
      value={mode}
      onChange={setMode}
      options={[
        { value: "read", label: <><BookOpen size={18} /> Read</> },
        { value: "edit", label: <><PencilLine size={18} /> Edit</> },
      ]}
    />
  );
}

function EpisodeIndex({ list, id, onPick }: { list: EpisodeMeta[]; id: string; onPick?: () => void }) {
  const here = useRef<HTMLAnchorElement>(null);
  // void: naye Chrome me scrollIntoView Promise lautata hai, React use cleanup samajh kar toot jata hai.
  useEffect(() => void here.current?.scrollIntoView({ block: "nearest" }), []);
  return (
    <ol className="index-list">
      {list.map((e) => (
        <li key={e.id}>
          <Link
            href={`/read?e=${e.id}`}
            ref={e.id === id ? here : undefined}
            aria-current={e.id === id ? "page" : undefined}
            onClick={onPick}
          >
            <b>{e.order}</b>
            <span>{e.title || e.hook}</span>
            {e.openNotes > 0 && <span className="badge">{e.openNotes}</span>}
          </Link>
        </li>
      ))}
    </ol>
  );
}

function EpisodeHead({ episode, editable, onSaved }: { episode: Episode; editable: boolean; onSaved: () => void }) {
  const { isAdmin } = useTeam();
  const [title, setTitle] = useState(episode.title);
  useEffect(() => setTitle(episode.title), [episode.title]);
  const locked = isLocked(episode.status);
  /** Title likhte-likhte episode band ho jaye to box turant nahi hatta, warna likha hua gayab ho jata. */
  const typing = title.trim() !== episode.title;
  async function save(patch: { title?: string; status?: Status }) {
    try {
      await call(`/api/episodes/${episode.id}`, "PATCH", patch);
      onSaved();
      toast(patch.status ? `Status: ${STATUS[patch.status]}` : "Title saved");
    } catch (err) {
      setTitle(episode.title);
      const mine = patch.title;
      if (mine && err instanceof Failure && err.code === "locked")
        toast(err.message, {
          bad: true,
          action: { label: "Copy my title", run: () => void copyText(mine, "Title copied") },
        });
      else toastError(err);
    }
  }
  const lock = locked && (
    <span style={{ display: "inline-flex", gap: 6, alignItems: "center" }}>
      <Lock size={16} /> {LOCKED}
    </span>
  );
  return (
    <header className="episode-head">
      <h1>
        <span className="sr">Episode </span>
        <span className="num">{episode.order}</span>
        {(!editable || (locked && !typing)) && episode.title && <span className="title">{episode.title}</span>}
      </h1>
      {editable && (!locked || isAdmin || typing) ? (
        <div className="row">
          {(!locked || typing) && (
            <input
              className="input"
              aria-label="Episode title"
              placeholder="Title (optional)"
              maxLength={120}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              onBlur={() => typing && void save({ title })}
            />
          )}
          {lock && (
            <span className="hint" style={{ marginTop: 0 }}>
              {lock}
            </span>
          )}
          {(!locked || isAdmin) && (
            <select
              className="input"
              aria-label="Status"
              value={episode.status}
              onChange={(e) => void save({ status: e.target.value as Status })}
            >
              {(Object.keys(STATUS) as Status[])
                .filter((s) => isAdmin || !isLocked(s))
                .map((s) => (
                  <option key={s} value={s}>
                    {STATUS[s]}
                  </option>
                ))}
            </select>
          )}
        </div>
      ) : (
        <p className="hint">
          {lock}
          <span>{STATUS[episode.status]}</span>
          <span>{readMinutes(episode.words)} min</span>
          <span>{episode.words.toLocaleString("en-IN")} {episode.words === 1 ? "word" : "words"}</span>
        </p>
      )}
    </header>
  );
}
