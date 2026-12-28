"use client";

import { Check, CornerDownRight, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { call, draft, toast, toastError, useTeam } from "@/lib/client";
import { ago, many, NOTE_KIND } from "@/lib/labels";
import type { Block, Note, NoteKind } from "@/lib/types";
import { Face } from "../ui";
import { findQuote, type Anchor } from "./marks";

const KINDS = Object.keys(NOTE_KIND) as NoteKind[];

export function KindPicker({ value, onChange }: { value: NoteKind; onChange: (kind: NoteKind) => void }) {
  return (
    <div className="kinds" role="group" aria-label="Note type">
      {KINDS.map((k) => (
        <button key={k} type="button" data-kind={k} aria-pressed={k === value} onClick={() => onChange(k)}>
          <i className="dot" />
          {NOTE_KIND[k]}
        </button>
      ))}
    </div>
  );
}

export function NoteComposer({
  episodeId,
  anchor,
  onSaved,
  onClose,
}: {
  episodeId: string;
  anchor: Anchor;
  onSaved: (note: Note) => void;
  onClose: () => void;
}) {
  const key = `${episodeId}:note:${anchor.blockId}:${anchor.start}:${anchor.quote.length}`;
  const [kind, setKind] = useState<NoteKind>("idea");
  const [text, setText] = useState(() => draft.get(key) ?? "");
  const [busy, setBusy] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  useEffect(() => area.current?.focus({ preventScroll: true }), []);

  async function save() {
    if (!text.trim() || busy) return;
    setBusy(true);
    try {
      const { note } = await call<{ note: Note }>(`/api/episodes/${episodeId}/notes`, "POST", {
        ...anchor,
        kind,
        text,
      });
      draft.set(key, null);
      onSaved(note);
    } catch (err) {
      toastError(err);
      setBusy(false);
    }
  }

  return (
    <form
      className="composer"
      onSubmit={(e) => {
        e.preventDefault();
        void save();
      }}
    >
      {anchor.quote ? <blockquote>{anchor.quote}</blockquote> : <p className="hint">Note on the whole paragraph</p>}
      <KindPicker value={kind} onChange={setKind} />
      <textarea
        ref={area}
        className="input"
        rows={3}
        aria-label="Note"
        placeholder="What should change, or what is your question?"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          draft.set(key, e.target.value || null);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            void save();
          }
          if (e.key === "Escape") {
            e.stopPropagation();
            onClose();
          }
        }}
      />
      <div className="row">
        <button type="submit" className="btn main small" disabled={busy || !text.trim()}>
          Add note
        </button>
        <button
          type="button"
          className="btn plain small"
          onClick={() => {
            draft.set(key, null);
            onClose();
          }}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}

export function NoteCard({
  note,
  block,
  open,
  showQuote,
  onOpen,
  onGo,
  onChanged,
}: {
  note: Note;
  block: Block | undefined;
  open: boolean;
  showQuote: boolean;
  onOpen?: () => void;
  /** Kahani me us line par le jao. */
  onGo?: () => void;
  onChanged: () => void;
}) {
  const { me, isAdmin, who } = useTeam();
  const [reply, setReply] = useState("");
  const [editing, setEditing] = useState<{ text: string; kind: NoteKind } | null>(null);
  const [busy, setBusy] = useState(false);
  const [sure, setSure] = useState(false);
  useEffect(() => {
    if (!sure) return;
    const timer = setTimeout(() => setSure(false), 4000);
    return () => clearTimeout(timer);
  }, [sure]);
  const author = who(note.by);
  const mine = note.by === me.id || isAdmin;
  const lost = !block ? "This paragraph was deleted" : note.quote && findQuote(note, block.text) < 0 ? "This line has changed" : "";

  async function run(work: () => Promise<unknown>, done?: string) {
    setBusy(true);
    try {
      await work();
      onChanged();
      if (done) toast(done);
      return true;
    } catch (err) {
      toastError(err);
      return false;
    } finally {
      setBusy(false);
    }
  }
  const url = `/api/notes/${note.id}`;
  const resolve = (resolved: boolean) => run(() => call(url, "PATCH", { resolved }), resolved ? "Note resolved" : "Note reopened");

  return (
    <article className="note" data-kind={note.kind} data-open={open || undefined} data-done={note.resolved || undefined}
      onClick={onOpen}
      tabIndex={open ? undefined : 0}
      onKeyDown={(e) => e.key === "Enter" && e.target === e.currentTarget && onOpen?.()}
    >
      <header>
        <Face person={author} small />
        <b>{author.name}</b>
        <time dateTime={note.at}>{ago(note.at)}</time>
        <span className="kind">{NOTE_KIND[note.kind]}</span>
      </header>
      {(showQuote || lost) && note.quote && (
        <button type="button" className="quote" onClick={onGo} disabled={!onGo || !block}>
          {note.quote}
        </button>
      )}
      {lost && <p className="hint">{lost}</p>}
      {editing ? (
        <div className="composer">
          <KindPicker value={editing.kind} onChange={(kind) => setEditing({ ...editing, kind })} />
          <textarea
            className="input"
            rows={3}
            aria-label="Edit note"
            value={editing.text}
            onChange={(e) => setEditing({ ...editing, text: e.target.value })}
          />
          <div className="row">
            <button
              type="button"
              className="btn main small"
              disabled={busy || !editing.text.trim()}
              onClick={async () => (await run(() => call(url, "PATCH", editing))) && setEditing(null)}
            >
              Save
            </button>
            <button type="button" className="btn plain small" onClick={() => setEditing(null)}>
              Cancel
            </button>
          </div>
        </div>
      ) : (
        <p className="note-text">{note.text}</p>
      )}

      {note.replies.length > 0 &&
        (open ? (
          <ul className="replies">
            {note.replies.map((r) => (
              <li key={r.id}>
                <b>{who(r.by).name}</b> <time dateTime={r.at}>{ago(r.at)}</time>
                <p className="note-text">{r.text}</p>
              </li>
            ))}
          </ul>
        ) : (
          <p className="hint">
            <CornerDownRight size={14} /> {many(note.replies.length, "reply", "replies")}
          </p>
        ))}

      {open && !editing && (
        <>
          {!note.resolved && (
            <form
              className="reply"
              onSubmit={async (e) => {
                e.preventDefault();
                if (reply.trim() && (await run(() => call(`${url}/replies`, "POST", { text: reply })))) setReply("");
              }}
            >
              <input
                className="input"
                aria-label="Reply"
                placeholder="Write a reply"
                value={reply}
                onChange={(e) => setReply(e.target.value)}
              />
              {reply.trim() && (
                <button type="submit" className="btn main small" disabled={busy}>
                  Send
                </button>
              )}
            </form>
          )}
          <footer>
            {note.resolved ? (
              <button type="button" disabled={busy} onClick={() => resolve(false)}>
                <RotateCcw size={16} /> Reopen
              </button>
            ) : (
              <button type="button" disabled={busy} onClick={() => resolve(true)}>
                <Check size={17} /> Resolve
              </button>
            )}
            {mine && (
              <>
                <button type="button" onClick={() => setEditing({ text: note.text, kind: note.kind })}>
                  <Pencil size={15} /> Edit
                </button>
                <button
                  type="button"
                  className={sure ? "sure" : undefined}
                  disabled={busy}
                  onClick={() => (sure ? void run(() => call(url, "DELETE"), "Note deleted") : setSure(true))}
                >
                  <Trash2 size={15} /> {sure ? "Confirm delete" : "Delete"}
                </button>
              </>
            )}
          </footer>
        </>
      )}
    </article>
  );
}

export interface MarginItem {
  key: string;
  blockId: string;
  node: ReactNode;
}

/** Laptop: har note apne paragraph ke theek saamne, haashiye me. */
export function Margin({ items, active, redraw }: { items: MarginItem[]; active: string | null; redraw: unknown }) {
  const box = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const el = box.current!;
    const place = () => {
      const top = el.getBoundingClientRect().top;
      const cards = [...el.children] as HTMLElement[];
      const want = cards.map((c) => {
        const para = document.querySelector(`.story [data-block="${c.dataset.for}"]`);
        return para ? para.getBoundingClientRect().top - top : null;
      });
      const at: number[] = [];
      const pass = (from: number, floor: number) => {
        for (let i = from; i < cards.length; i++) {
          at[i] = Math.max(want[i] ?? floor, floor);
          floor = at[i] + cards[i].offsetHeight + 10;
        }
      };
      const a = cards.findIndex((c) => c.dataset.key === active);
      pass(0, 0);
      if (a > 0 && want[a] !== null) {
        // Khula hua note apni line se chipka rahe, baaki khisak jayein.
        pass(a, want[a]!);
        for (let i = a - 1; i >= 0; i--) at[i] = Math.min(at[i], at[i + 1] - cards[i].offsetHeight - 10);
        if (at[0] < 0) pass(0, 0);
      }
      cards.forEach((c, i) => (c.style.transform = `translateY(${Math.round(at[i])}px)`));
      const last = cards.length - 1;
      el.style.minHeight = last < 0 ? "" : at[last] + cards[last].offsetHeight + 40 + "px";
    };
    place();
    const watch = new ResizeObserver(place);
    [...el.children].forEach((c) => watch.observe(c));
    const story = document.querySelector(".story");
    if (story) watch.observe(story);
    return () => watch.disconnect();
  }, [items, active, redraw]);

  return (
    <div className="margin" ref={box}>
      {items.map((i) => (
        <div key={i.key} data-key={i.key} data-for={i.blockId}>
          {i.node}
        </div>
      ))}
    </div>
  );
}
