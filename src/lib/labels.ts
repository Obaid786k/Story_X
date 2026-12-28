import type { ChangeType, Cover, NoteKind, Status } from "./types";

export const STATUS: Record<Status, string> = {
  draft: "Draft",
  review: "In review",
  final: "Final",
  published: "Published",
};

export const COVERS: Record<Cover, string> = {
  haldi: "Yellow",
  gulabi: "Pink",
  mehndi: "Green",
  neela: "Blue",
  jamuni: "Purple",
  firozi: "Teal",
};

export const NOTE_KIND: Record<NoteKind, string> = {
  fix: "Fix",
  idea: "Suggestion",
  ask: "Question",
  voice: "Voice-over",
};

export const CHANGE: Record<ChangeType, string> = {
  upload: "uploaded the episode",
  edit: "edited a paragraph",
  insert: "added a paragraph",
  delete: "deleted a paragraph",
  restore: "restored an earlier version",
  replace: "re-uploaded the full text",
  status: "changed the status",
  title: "changed the title",
  remove: "removed the episode",
  "bring-back": "restored the removed episode",
  copy: "copied this from another story",
};

/** Final ya publish ho chuka episode band rehta hai: text aur title tabhi badalte hain jab admin status wapas kare. */
export const isLocked = (status: Status) => status === "final" || status === "published";
export const LOCKED = "This episode is final";

/** "1 note", "3 notes". */
export const many = (n: number, one: string, more = one + "s") => `${n} ${n === 1 ? one : more}`;

/**
 * Copy kiye episodes doosri kahani me kis number par jayenge: wahan khali ho to wahi number, warna wahan ke
 * sabse bade number ke aage ka pehla khali. Screen aur server dono yahi use karte hain.
 */
export function newNumbers(wanted: number[], taken: number[]): number[] {
  const used = new Set(taken);
  const free = wanted.map((n) => !used.has(n));
  let last = Math.max(0, ...taken);
  wanted.forEach((n) => used.add(n));
  return wanted.map((n, i) => {
    if (free[i]) return n;
    do last++;
    while (used.has(last));
    return last;
  });
}

export const episodeName = (e: { order: number; title: string }) =>
  e.title ? `Episode ${e.order}: ${e.title}` : `Episode ${e.order}`;

const DAY = 86_400_000;
const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();

export function dayLabel(iso: string): string {
  const d = new Date(iso);
  const days = Math.round((startOfDay(new Date()) - startOfDay(d)) / DAY);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  return d.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "long",
    year: d.getFullYear() === new Date().getFullYear() ? undefined : "numeric",
  });
}

export const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" });

export function ago(iso: string): string {
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60_000);
  if (mins < 1) return "Just now";
  if (mins < 60) return `${mins} min ago`;
  if (mins < 60 * 12) return `${Math.floor(mins / 60)} hr ago`;
  const day = dayLabel(iso);
  return day === "Today" || day === "Yesterday" ? `${day}, ${clock(iso)}` : day;
}
