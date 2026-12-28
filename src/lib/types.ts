export type Role = "admin" | "member";
export type Status = "draft" | "review" | "final" | "published";
export type NoteKind = "fix" | "idea" | "ask" | "voice";

export interface Person {
  id: string;
  name: string;
  color: number;
}

export interface Me extends Person {
  username: string;
  role: Role;
  tempPassword: boolean;
}

export type Cover = "haldi" | "gulabi" | "mehndi" | "neela" | "jamuni" | "firozi";

export interface Story {
  id: string;
  title: string;
  tagline: string;
  cover: Cover;
  episodes: number;
  openNotes: number;
  updatedAt: string;
  /** true: poori team. false: sirf members aur admin. Ye dono sirf admin ko milte hain. */
  everyone?: boolean;
  members?: string[];
}

export interface Bootstrap {
  me: Me;
  people: Person[];
}

export interface Block {
  id: string;
  text: string;
  rev: number;
  by?: string;
  at?: string;
}

export interface Progress {
  blockId: string | null;
  pct: number;
  at: string;
}

export interface EpisodeMeta {
  id: string;
  storyId: string;
  order: number;
  title: string;
  status: Status;
  hook: string;
  words: number;
  paras: number;
  rev: number;
  notesRev: number;
  updatedAt: string;
  updatedBy: string;
  openNotes: number;
  progress: Progress | null;
}

export interface Episode extends Omit<EpisodeMeta, "openNotes"> {
  blocks: Block[];
}

export interface Reply {
  id: string;
  by: string;
  text: string;
  at: string;
}

export interface Note {
  id: string;
  episodeId: string;
  blockId: string;
  quote: string;
  start: number;
  kind: NoteKind;
  text: string;
  by: string;
  at: string;
  edited: boolean;
  resolved: boolean;
  resolvedBy: string | null;
  replies: Reply[];
}

export interface NoteWithEpisode extends Note {
  episode: { order: number; title: string };
}

export type ChangeType =
  | "upload"
  | "edit"
  | "insert"
  | "delete"
  | "restore"
  | "replace"
  | "status"
  | "title"
  | "remove"
  | "bring-back"
  | "copy";

export interface Change {
  id: string;
  episodeId: string;
  type: ChangeType;
  blockId: string | null;
  before: string;
  after: string;
  by: string;
  at: string;
  episode?: { order: number; title: string; removed: boolean };
}

export interface LivePerson extends Person {
  blockId: string | null;
  editing: boolean;
}

export interface Live {
  rev: number;
  notesRev: number;
  people: LivePerson[];
}

export interface TeamUser extends Person {
  username: string;
  role: Role;
  active: boolean;
  createdAt: string;
  lastSeenAt: string | null;
}
