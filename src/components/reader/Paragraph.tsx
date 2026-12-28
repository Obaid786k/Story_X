"use client";

import { memo } from "react";
import { many } from "@/lib/labels";
import type { Block, LivePerson, Note } from "@/lib/types";
import { paint } from "./marks";

const NONE: Note[] = [];

export const Paragraph = memo(function Paragraph({
  block,
  notes = NONE,
  selected,
  editable,
  active,
  person,
}: {
  block: Block;
  notes?: Note[];
  selected: boolean;
  editable: boolean;
  active: string | null;
  person?: LivePerson;
}) {
  return (
    <div className="para" data-block={block.id} data-selected={selected || undefined}>
      <p lang="hi" data-text={block.id} tabIndex={editable ? 0 : undefined}>
        {paint(block.text, notes, active)}
      </p>
      {notes.length > 0 && (
        <button
          type="button"
          className="marker"
          data-marker={block.id}
          data-kind={notes[0].kind}
          aria-label={`${many(notes.length, "note")} on this paragraph`}
        >
          {notes.length}
        </button>
      )}
      {person?.editing && (
        <span className="writing" data-c={person.color}>
          {person.name} is editing
        </span>
      )}
    </div>
  );
});
