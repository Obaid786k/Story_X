/** Kahani ko paragraphs me todta hai. Har nayi line = naya paragraph. */
export function splitParas(text: string): string[] {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/\u00a0/g, " ")
    .split("\n")
    .map((line) => line.replace(/[ \t]+/g, " ").trim())
    .filter(Boolean);
}

export function countWords(text: string): number {
  return text.split(/\s+/).filter(Boolean).length;
}

/** Bolne ki speed (video ke liye) aur padhne ki speed alag hoti hai. */
export const readMinutes = (words: number) => Math.max(1, Math.round(words / 190));

const GREETING = /^["“'‘]?(हे|हेलो|हैलो|हाय|नमस्ते|नमस्कार|hey|hello|hi)(\s|,|।|!)/i;

/** List me dikhane wali line: "हे एवरीवन" wali shuruaat chhodkar kahani ki pehli line. */
export function hookLine(paras: string[]): string {
  const line = paras.find((p) => !GREETING.test(p)) ?? paras[0] ?? "";
  return line.length > 160 ? line.slice(0, 160).replace(/\s+\S*$/, "") + "…" : line;
}

const DEVANAGARI_DIGITS = "०१२३४५६७८९";
export const latinDigits = (s: string) =>
  s.replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d)));

/** Number wale box ke liye: sirf ank, Hindi ank (१८) bhi chalte hain. */
export const onlyDigits = (s: string) => latinDigits(s).replace(/\D/g, "");

/** Naam ka pehla poora akshar, matra ke saath ("नेहा" se "ने"). */
export function firstLetter(name: string): string {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl)
    return [...new Intl.Segmenter("hi", { granularity: "grapheme" }).segment(name)][0]?.segment ?? "";
  return name.match(/^.[\u093a-\u094f\u0900-\u0903]*/u)?.[0] ?? "";
}

/** Title ke sabse lambe shabd ki andaazan chaudai (em me), taaki bada title apni jagah se bahar na nikle. */
export const titleWidth = (title: string) =>
  Math.max(
    1,
    ...title.split(/\s+/).map((word) =>
      [...word].reduce((sum, c) => sum + (/\p{M}/u.test(c) ? 0 : /[\u0900-\u097f]/.test(c) ? 0.8 : 0.58), 0),
    ),
  );

/** "Part 18.txt", "एपिसोड १८", "18 - झील" jaise naam se number nikalta hai. */
export function guessNumber(name: string): number | null {
  const s = latinDigits(name);
  const tagged = s.match(/(?:part|episode|ep|chapter|पार्ट|भाग|एपिसोड|अध्याय)[\s._:#-]*(\d{1,4})/i);
  const n = tagged?.[1] ?? s.match(/(\d{1,4})/)?.[1];
  return n && Number(n) > 0 ? Number(n) : null;
}

type Piece = { kind: "same" | "add" | "del"; text: string };

/** Shabd-dar-shabd fark: kya hata, kya juda. */
export function wordDiff(before: string, after: string): Piece[] {
  const a = before.split(/(\s+)/).filter(Boolean);
  const b = after.split(/(\s+)/).filter(Boolean);
  if (a.length * b.length > 4_000_000) {
    return [
      { kind: "del", text: before },
      { kind: "add", text: after },
    ];
  }
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length;
  let endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }
  const n = endA - start;
  const m = endB - start;
  const w = m + 1;
  const table = new Uint32Array((n + 1) * w);
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      table[i * w + j] =
        a[start + i] === b[start + j]
          ? table[(i + 1) * w + j + 1] + 1
          : Math.max(table[(i + 1) * w + j], table[i * w + j + 1]);

  const out: Piece[] = [];
  const push = (kind: Piece["kind"], text: string) => {
    const last = out[out.length - 1];
    if (last?.kind === kind) last.text += text;
    else if (text) out.push({ kind, text });
  };
  push("same", a.slice(0, start).join(""));
  let i = 0;
  let j = 0;
  while (i < n || j < m) {
    if (i < n && j < m && a[start + i] === b[start + j]) {
      push("same", a[start + i]);
      i++;
      j++;
    } else if (i < n && (j >= m || table[(i + 1) * w + j] >= table[i * w + j + 1])) {
      push("del", a[start + i++]);
    } else {
      push("add", b[start + j++]);
    }
  }
  push("same", a.slice(endA).join(""));
  return out;
}

/** Lambe badlav me sirf badli hui jagah ke aas-paas ka text dikhane ke liye. */
export function trimDiff(pieces: Piece[], keep = 60): Piece[] {
  return pieces.map((p, i) => {
    if (p.kind !== "same" || p.text.length <= keep * 2) return p;
    const first = i === 0;
    const last = i === pieces.length - 1;
    if (first && last) return p;
    // Shabd ke beech me nahi kaatna.
    const head = p.text.slice(0, keep).replace(/\S*$/, "");
    const tail = p.text.slice(-keep).replace(/^\S*/, "");
    if (first) return { ...p, text: "…" + tail };
    if (last) return { ...p, text: head + "…" };
    return { ...p, text: head + "…" + tail };
  });
}
