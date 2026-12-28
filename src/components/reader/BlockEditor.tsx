"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { call, copyText, draft, Failure, messageOf, toast, useTeam } from "@/lib/client";
import { wordDiff } from "@/lib/text";
import type { Block, Episode } from "@/lib/types";
import { Sheet } from "../ui";

interface Props {
  episodeId: string;
  /** null = naya paragraph. */
  block: Block | null;
  after: string | null;
  /** Upar wala paragraph kisi ne hata diya ho to isi number par judega. */
  pos: number;
  /** Mobile par poori screen me khulta hai. */
  full: boolean;
  context?: string;
  onSaved: (episode: Episode, blockId: string) => void;
  /** refresh: kisi aur ka naya text turant dikhana hai. */
  onClose: (refresh?: boolean) => void;
}

export function BlockEditor({ episodeId, block, after, pos, full, context, onSaved, onClose }: Props) {
  const { who } = useTeam();
  const key = `${episodeId}:${block?.id ?? "new-" + after}`;
  const [saved] = useState(() => {
    try {
      return JSON.parse(draft.get(key) ?? "null") as { text: string; rev: number } | null;
    } catch {
      return null;
    }
  });
  const original = block?.text ?? "";
  const [text, setText] = useState(saved?.text ?? original);
  const [rev, setRev] = useState(saved?.rev ?? block?.rev ?? 0);
  const [recovered, setRecovered] = useState(!!saved && saved.text !== original);
  const [theirs, setTheirs] = useState<Block | null>(null);
  const [gone, setGone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  /** Likhte-likhte admin ne episode final kar diya: save nahi hoga, par likha hua yahin rahega. */
  const [locked, setLocked] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    const el = area.current;
    if (!el) return;
    el.focus({ preventScroll: full });
    el.setSelectionRange(el.value.length, el.value.length);
  }, [full]);

  useLayoutEffect(() => {
    const el = area.current;
    if (!el || full) return;
    el.style.height = "0";
    el.style.height = el.scrollHeight + "px";
  }, [text, full, theirs]);

  function type(value: string) {
    setText(value);
    setRecovered(false);
    draft.set(key, value === original ? null : JSON.stringify({ text: value, rev }));
  }

  async function save(useRev = rev) {
    if (!text.trim()) {
      setError("An empty paragraph cannot be saved. To remove it, close the editor and choose \u201cDelete\u201d.");
      return;
    }
    setBusy(true);
    setError("");
    setLocked(false);
    try {
      const base = `/api/episodes/${episodeId}/blocks`;
      const result = await (block
        ? call<{ episode: Episode; blockId?: string }>(`${base}/${block.id}`, "PATCH", { text, rev: useRev })
        : call<{ episode: Episode; blockId?: string }>(base, "POST", { text, after, pos }));
      draft.set(key, null);
      onSaved(result.episode, block?.id ?? result.blockId ?? "");
    } catch (err) {
      setBusy(false);
      if (err instanceof Failure && err.code === "conflict") {
        const current = err.data.current as Block;
        setTheirs(current);
        setRev(current.rev);
      } else if (err instanceof Failure && err.code === "gone") setGone(true);
      else {
        setError(messageOf(err));
        if (err instanceof Failure && err.code === "locked") {
          setLocked(true);
          setTheirs(null);
        }
      }
    }
  }

  const dirty = text !== original;

  function discard() {
    draft.set(key, null);
    onClose(!!theirs || gone);
  }
  /** Bina save kiye band karna: likha hua is device par bacha rehta hai. */
  function leave() {
    if (dirty && text.trim())
      toast(block ? "Draft kept. Open this paragraph again to continue." : "Draft kept. Add a paragraph here again to continue.");
    onClose();
  }
  const saveButton = (
    <button type="button" className="btn main small" disabled={busy || (!!block && !dirty)} onClick={() => save()}>
      {busy ? "Saving…" : "Save"}
    </button>
  );

  const body = theirs ? (
    <div className="clash">
      <p>
        <b>{who(theirs.by).name}</b> just changed this paragraph. Your version is in green, theirs is struck through.
      </p>
      <div className="diff">
        {wordDiff(theirs.text, text).map((p, i) =>
          p.kind === "same" ? p.text : p.kind === "add" ? <ins key={i}>{p.text}</ins> : <del key={i}>{p.text}</del>,
        )}
      </div>
      <div className="row">
        <button type="button" className="btn main small" disabled={busy} onClick={() => save(theirs.rev)}>
          Save mine
        </button>
        <button type="button" className="btn small" onClick={() => setTheirs(null)}>
          Keep editing
        </button>
        <button type="button" className="btn plain small" onClick={discard}>
          Keep theirs
        </button>
      </div>
    </div>
  ) : gone ? (
    <div className="clash">
      <p>Someone deleted this paragraph while you were editing. Copy your text, then add it somewhere else.</p>
      <div className="row">
        <button type="button" className="btn main small" onClick={() => copyText(text, "Text copied")}>
          Copy my text
        </button>
        <button type="button" className="btn plain small" onClick={discard}>
          Close
        </button>
      </div>
    </div>
  ) : (
    <>
      {recovered && (
        <p className="hint">
          This is your unsaved draft from last time.{" "}
          <button
            type="button"
            onClick={() => {
              type(original);
              setRev(block?.rev ?? 0);
            }}
          >
            Use the saved version
          </button>
        </p>
      )}
      <textarea
        ref={area}
        lang="hi"
        value={text}
        aria-label={block ? "Paragraph text" : "New paragraph"}
        placeholder="Write here…"
        onChange={(e) => type(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
            e.preventDefault();
            void save();
          }
          if (e.key === "Escape" && !full) {
            e.preventDefault();
            e.stopPropagation();
            leave();
          }
        }}
      />
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      {locked && (
        <div className="row">
          <button type="button" className="btn" onClick={() => copyText(text, "Text copied")}>
            Copy my text
          </button>
        </div>
      )}
    </>
  );

  if (full)
    return (
      <Sheet
        full
        title={block ? "Edit paragraph" : "New paragraph"}
        onClose={leave}
        actions={theirs || gone ? undefined : saveButton}
      >
        <div className="write-full">
          {context && !theirs && !gone && <p className="context">{context}</p>}
          {body}
        </div>
      </Sheet>
    );

  return (
    <div className="write" data-block={block?.id}>
      {body}
      {!theirs && !gone && (
        <div className="row">
          {saveButton}
          <button type="button" className="btn plain small" onClick={locked ? leave : discard}>
            Cancel
          </button>
          <span className="hint">Press Enter for a new paragraph.<span className="mouse-only">Ctrl+Enter to save.</span></span>
        </div>
      )}
    </div>
  );
}
