"use client";

import { FileUp, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { call, messageOf, refreshEpisodes, toast, useEpisodes } from "@/lib/client";
import { isLocked, many } from "@/lib/labels";
import { countWords, guessNumber, hookLine, onlyDigits, splitParas } from "@/lib/text";
import type { Story } from "@/lib/types";
import { Segments } from "../ui";
import { readFile } from "./readFile";

interface Ready {
  key: number;
  source: string;
  order: string;
  title: string;
  text: string;
  words: number;
  paras: number;
  hook: string;
  error?: string;
}

let nextKey = 1;

export function Upload({ story, several }: { story: Story; several: boolean }) {
  const { data } = useEpisodes(story.id);
  const [how, setHow] = useState<"files" | "paste">("files");
  const [ready, setReady] = useState<Ready[]>([]);
  const [problems, setProblems] = useState<string[]>([]);
  const [paste, setPaste] = useState("");
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState("");
  const input = useRef<HTMLInputElement>(null);

  const existing = new Map(data?.episodes.map((e) => [e.order, e]));
  /** Is number wala episode final hai: ye bheja nahi jata, baaki sab jate hain. */
  const isClosed = (r: Ready) => {
    const old = existing.get(Number(r.order));
    return !!old && isLocked(old.status);
  };
  const sending = ready.filter((r) => !isClosed(r));
  const highest = Math.max(0, ...existing.keys(), ...ready.map((r) => Number(r.order) || 0));

  const prepare = (source: string, text: string, order: number): Ready => {
    const paras = splitParas(text);
    return {
      key: nextKey++,
      source,
      order: String(order),
      title: "",
      text,
      words: countWords(text),
      paras: paras.length,
      hook: hookLine(paras),
    };
  };

  async function addFiles(files: File[]) {
    const failed: string[] = [];
    const added: Ready[] = [];
    let after = highest;
    const sorted = [...files].sort((a, b) => a.name.localeCompare(b.name, "en", { numeric: true }));
    for (const file of sorted) {
      try {
        const text = await readFile(file);
        if (!text.trim()) throw new Error("The file is empty.");
        const order = guessNumber(file.name.replace(/\.[^.]+$/, "")) ?? after + 1;
        after = Math.max(after, order);
        added.push(prepare(file.name, text, order));
      } catch (err) {
        failed.push(`${file.name}: ${(err as Error).message}`);
      }
    }
    setProblems(failed);
    setReady((r) => [...r, ...added].sort((a, b) => Number(a.order) - Number(b.order)));
  }

  const update = (key: number, patch: Partial<Ready>) =>
    setReady((list) => list.map((r) => (r.key === key ? { ...r, ...patch, error: undefined } : r)));

  async function uploadAll() {
    let done = 0;
    for (const item of sending) {
      setBusy(`Uploading ${done + 1} of ${sending.length}…`);
      const order = Number(item.order);
      const old = existing.get(order);
      try {
        if (old) {
          await call(`/api/episodes/${old.id}/content`, "PUT", { text: item.text });
          if (item.title.trim()) await call(`/api/episodes/${old.id}`, "PATCH", { title: item.title });
        } else await call(`/api/stories/${story.id}/episodes`, "POST", { order, title: item.title, text: item.text });
        done++;
        setReady((list) => list.filter((r) => r.key !== item.key));
      } catch (err) {
        setReady((list) => list.map((r) => (r.key === item.key ? { ...r, error: messageOf(err) } : r)));
      }
    }
    setBusy("");
    await refreshEpisodes();
    if (done) toast(`${many(done, "episode")} uploaded`);
  }

  const orders = ready.map((r) => Number(r.order));
  const repeated = orders.find((n, i) => orders.indexOf(n) !== i);
  const invalid = orders.some((n) => !Number.isInteger(n) || n < 1 || n > 9999);

  return (
    <section className="block">
      <div className="page-head">
        <h2>Add episodes</h2>
        <Segments
          label="How to add"
          value={how}
          onChange={setHow}
          options={[
            { value: "files", label: "Files" },
            { value: "paste", label: "Paste" },
          ]}
        />
      </div>

      {how === "files" ? (
        <div
          className={over ? "drop over" : "drop"}
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            void addFiles([...e.dataTransfer.files]);
          }}
        >
          <button type="button" className="btn main" onClick={() => input.current?.click()}>
            <FileUp size={20} /> Choose files
          </button>
          <p>.txt, .md or .docx. You can choose several files at once. If the file name has a number, such as “part 18.txt”, it becomes the episode number.</p>
          <input
            ref={input}
            type="file"
            multiple
            hidden
            accept=".txt,.md,.docx,text/plain,text/markdown,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={(e) => {
              void addFiles([...(e.target.files ?? [])]);
              e.target.value = "";
            }}
          />
        </div>
      ) : (
        <div className="stack" style={{ maxWidth: "none" }}>
          <textarea
            className="input"
            rows={9}
            aria-label="Full episode text"
            placeholder="Paste the full episode text here"
            value={paste}
            onChange={(e) => setPaste(e.target.value)}
          />
          <button
            type="button"
            className="btn"
            style={{ justifySelf: "start" }}
            disabled={!paste.trim()}
            onClick={() => {
              setReady((r) => [...r, prepare("Pasted text", paste, highest + 1)]);
              setPaste("");
            }}
          >
            Continue
          </button>
        </div>
      )}

      {problems.map((p) => (
        <p key={p} className="form-error" style={{ marginTop: 12 }}>
          {p}
        </p>
      ))}

      {ready.length > 0 && (
        <>
          <ul className="ready">
            {ready.map((r) => {
              const old = existing.get(Number(r.order));
              return (
                <li key={r.key}>
                  <label className="field">
                    <span>Number</span>
                    <input
                      className="input"
                      inputMode="numeric"
                      value={r.order}
                      onChange={(e) => update(r.key, { order: onlyDigits(e.target.value) })}
                    />
                  </label>
                  <label className="field">
                    <span>Title (optional)</span>
                    <input className="input" maxLength={120} value={r.title} onChange={(e) => update(r.key, { title: e.target.value })} />
                  </label>
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`Remove ${r.source}`}
                    onClick={() => setReady((list) => list.filter((x) => x.key !== r.key))}
                  >
                    <Trash2 size={20} />
                  </button>
                  <p className="preview">{r.hook}</p>
                  <p className="facts">
                    <span>{r.source}</span>
                    <span>{r.words.toLocaleString("en-IN")} {r.words === 1 ? "word" : "words"}</span>
                    <span>{many(r.paras, "paragraph")}</span>
                    {old && (
                      <span className="warn">
                        {isClosed(r)
                          ? `Episode ${old.order} is final, so this will not be uploaded. Set its status back to Draft first, or use another number.`
                          : `Episode ${old.order} already exists. Its text will be replaced and its notes will be kept.`}
                      </span>
                    )}
                    {r.error && <span className="warn">{r.error}</span>}
                  </p>
                </li>
              );
            })}
          </ul>
          <div className="row" style={{ marginTop: 16 }}>
            <button type="button" className="btn main" disabled={!!busy || !data || !sending.length || invalid || repeated !== undefined} onClick={uploadAll}>
              {busy ||
                (sending.length < 2 ? "Upload" : `Upload ${sending.length} episodes`) + (several ? ` to “${story.title}”` : "")}
            </button>
            {repeated !== undefined && !invalid && <span className="form-error">Number {repeated} is used twice.</span>}
            {invalid && <span className="form-error">Enter a number from 1 to 9999 for every episode.</span>}
          </div>
        </>
      )}
    </section>
  );
}
