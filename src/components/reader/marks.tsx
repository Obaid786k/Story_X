import type { ReactNode } from "react";
import type { Note } from "@/lib/types";

/** Note ki line abhi paragraph me kahan hai? Line badal gayi ho to -1. */
export function findQuote(note: Note, text: string): number {
  if (!note.quote) return -1;
  return text.startsWith(note.quote, note.start) ? note.start : text.indexOf(note.quote);
}

/** Paragraph ke text me note wali lines par rang lagata hai (ek dusre ke upar aaye notes bhi). */
export function paint(text: string, notes: Note[], active: string | null): ReactNode {
  const spans = notes
    .map((note) => ({ note, from: findQuote(note, text) }))
    .filter((s) => s.from >= 0)
    .map((s) => ({ ...s, to: s.from + s.note.quote.length }));
  if (!spans.length) return text;

  const cuts = [...new Set([0, text.length, ...spans.flatMap((s) => [s.from, s.to])])].sort((a, b) => a - b);
  return cuts.slice(0, -1).map((from, i) => {
    const to = cuts[i + 1];
    const piece = text.slice(from, to);
    const over = spans.filter((s) => s.from <= from && s.to >= to);
    if (!over.length) return piece;
    // Sabse chhota note upar, taaki lambe note ke andar wala bhi dab sake.
    const top = over.reduce((a, b) => (b.to - b.from < a.to - a.from ? b : a)).note;
    return (
      <mark key={from} data-note={top.id} data-kind={top.kind} data-on={over.some((s) => s.note.id === active) || undefined}>
        {piece}
      </mark>
    );
  });
}

export interface Anchor {
  blockId: string;
  quote: string;
  start: number;
}

/** Ungli ya mouse se chuni hui line ko paragraph + jagah me badalta hai. */
export function readSelection(): (Anchor & { rect: DOMRect }) | null {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
  const range = sel.getRangeAt(0);
  const el = (range.startContainer instanceof Element ? range.startContainer : range.startContainer.parentElement)
    ?.closest<HTMLElement>("[data-text]");
  if (!el) return null;

  const clipped = range.cloneRange();
  if (!el.contains(range.endContainer)) clipped.setEnd(el, el.childNodes.length);
  const before = document.createRange();
  before.setStart(el, 0);
  before.setEnd(clipped.startContainer, clipped.startOffset);

  const raw = clipped.toString();
  const quote = raw.trim();
  if (!quote) return null;
  return {
    blockId: el.dataset.text!,
    quote,
    start: before.toString().length + (raw.length - raw.trimStart().length),
    rect: clipped.getBoundingClientRect(),
  };
}
