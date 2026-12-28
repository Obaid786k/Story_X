"use client";

import { Check, RotateCcw } from "lucide-react";
import { useState } from "react";
import { many, NOTE_KIND } from "@/lib/labels";
import type { NoteKind } from "@/lib/types";
import { Face } from "../ui";

interface Sample {
  id: string;
  kind: NoteKind;
  by: { id: string; name: string; color: number };
  text: string;
}

const SAMPLES: Sample[] = [
  { id: "ask", kind: "ask", by: { id: "r", name: "रोहित", color: 2 }, text: "घड़ी तो रुकी हुई थी। फिर इसे टाइम कैसे पता?" },
  { id: "voice", kind: "voice", by: { id: "n", name: "नेहा", color: 1 }, text: "यहां दो सेकंड रुकना, फिर अगली लाइन धीमी आवाज में।" },
];

/** Landing page par app ka chhota sa asli tukda: line dabao, note padho, hal karo. */
export function DemoSheet() {
  const [done, setDone] = useState<string[]>([]);
  const [active, setActive] = useState<string | null>("ask");
  const left = SAMPLES.filter((s) => !done.includes(s.id));
  const note = left.find((s) => s.id === active) ?? left[0];

  const mark = (id: string, text: string) =>
    done.includes(id) ? (
      text
    ) : (
      <mark
        data-kind={SAMPLES.find((s) => s.id === id)!.kind}
        data-on={note?.id === id || undefined}
        role="button"
        tabIndex={0}
        onClick={() => setActive(id)}
        onKeyDown={(e) => {
          if (e.key !== "Enter" && e.key !== " ") return;
          e.preventDefault();
          setActive(id);
        }}
      >
        {text}
      </mark>
    );

  return (
    <div className="demo">
      <header>
        <b>1</b>
        <span>आखिरी ट्रेन</span>
        {left.length > 0 && (
          <span className="badge" aria-label={many(left.length, "open note")}>
            {left.length}
          </span>
        )}
      </header>
      <div className="story">
        <p>रात के {mark("ask", "ग्यारह बजे")} स्टेशन पर सिर्फ तीन लोग थे। एक चाय वाला, एक सोता हुआ कुली, और मीरा।</p>
        <p>चाय वाले ने पटरी की तरफ देखा और {mark("voice", "उसके हाथ से गिलास छूट गया")}। दूर से एक लाल बत्ती आ रही थी।</p>
      </div>
      <div aria-live="polite">
        {note ? (
          <article className="note" data-kind={note.kind} data-open>
            <header>
              <Face person={note.by} small />
              <b>{note.by.name}</b>
              <span className="kind">{NOTE_KIND[note.kind]}</span>
            </header>
            <p className="note-text">{note.text}</p>
            <footer>
              <button type="button" onClick={() => setDone([...done, note.id])}>
                <Check size={17} /> Resolve
              </button>
            </footer>
          </article>
        ) : (
          <div className="demo-done">
            <p>All notes are resolved. The episode is ready to be marked final.</p>
            <button
              type="button"
              className="btn small"
              onClick={() => {
                setDone([]);
                setActive("ask");
              }}
            >
              <RotateCcw size={16} /> Start over
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
