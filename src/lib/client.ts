"use client";

import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import useSWR, { mutate } from "swr";
import type { Bootstrap, Episode, EpisodeMeta, Note, Person, Story } from "./types";

/* ---------- Server se baat ---------- */

export class Failure extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public data: Record<string, unknown>,
  ) {
    super(message);
  }
}

/** Wo jawab jo internet se nahi, is device par rakhi copy se aaye (sw.js ka X-From-Cache). */
const fromCache = new WeakSet<object>();

export async function call<T = Record<string, never>>(
  url: string,
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" = "GET",
  body?: unknown,
  keepalive = false,
): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      keepalive,
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    network.set(false);
    throw new Failure(0, "offline", "You are offline. Try again when you are connected.", {});
  }
  network.set(!res.headers.has("X-From-Cache"));
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (res.headers.has("X-From-Cache")) fromCache.add(data);
  if (!res.ok) {
    // Adhura likha hua text device par bacha rehta hai, login ke baad wapas milega.
    if (res.status === 401 && data.error === "login" && !["/login", "/welcome"].includes(location.pathname))
      location.replace("/login?next=" + encodeURIComponent(location.pathname + location.search));
    throw new Failure(
      res.status,
      String(data.error ?? "server"),
      String(data.message ?? "Something went wrong. Try again."),
      data,
    );
  }
  return data as T;
}

export const messageOf = (err: unknown) =>
  err instanceof Failure ? err.message : "Something went wrong. Try again.";

/* ---------- Chhota sa store: online/offline aur toasts ---------- */

function createStore<T>(initial: T) {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next: T) {
      if (Object.is(next, value)) return;
      value = next;
      listeners.forEach((l) => l());
    },
    subscribe(l: () => void) {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
  };
}

const network = createStore(true);
export function useOnline() {
  useEffect(() => {
    const off = () => network.set(false);
    const on = () => network.set(true);
    if (!navigator.onLine) off();
    window.addEventListener("offline", off);
    window.addEventListener("online", on);
    return () => {
      window.removeEventListener("offline", off);
      window.removeEventListener("online", on);
    };
  }, []);
  const online = useSyncExternalStore(network.subscribe, network.get, () => true);
  useEffect(() => {
    if (online) return;
    // Net wapas aate hi patti khud hat jaye.
    const timer = setInterval(() => navigator.onLine && void call("/api/me").catch(() => {}), 8000);
    return () => clearInterval(timer);
  }, [online]);
  return online;
}

export interface Toast {
  id: number;
  text: string;
  bad?: boolean;
  action?: { label: string; run: () => void };
}
const NO_TOASTS: Toast[] = [];
const toasts = createStore<Toast[]>(NO_TOASTS);
let toastId = 0;
export function toast(text: string, options: Omit<Toast, "id" | "text"> = {}) {
  const id = ++toastId;
  toasts.set([...toasts.get().slice(-1), { id, text, ...options }]);
  setTimeout(() => dismissToast(id), options.action ? 8000 : options.bad ? 6000 : 2600);
}
export const dismissToast = (id: number) => toasts.set(toasts.get().filter((t) => t.id !== id));
export const useToasts = () => useSyncExternalStore(toasts.subscribe, toasts.get, () => NO_TOASTS);
export const toastError = (err: unknown) => toast(messageOf(err), { bad: true });

/* ---------- Data ---------- */

const get = (url: string) => call(url);

export const useBoot = () =>
  useSWR<Bootstrap, Failure>("/api/me", get as never, { revalidateOnFocus: false });

/** Login ke andar wale har page par ye data maujood rehta hai. */
export function useTeam() {
  const { data } = useBoot();
  const people = useMemo(() => new Map(data?.people.map((p) => [p.id, p])), [data]);
  const who = (id: string | null | undefined): Person =>
    people.get(id ?? "") ?? { id: id ?? "", name: "Former member", color: 0 };
  return { me: data!.me, isAdmin: data!.me.role === "admin", who };
}

export const useStories = () => useSWR<{ stories: Story[] }, Failure>("/api/stories", get as never);

/** Sab kahaniyon ki list. Sirf "/" ek hi kahani hone par seedha usi ko khol deta hai. */
export const ALL_STORIES = "/?all";

/** "/" par abhi list dikhani hai, ya akeli kahani seedha? */
export function useShelf(): boolean {
  const asked = useSearchParams().has("all");
  return useStories().data?.stories.length !== 1 || asked;
}

const LAST = "story";
export function rememberStory(id: string) {
  try {
    localStorage.setItem(LAST, id);
  } catch {}
}

/** Abhi kaun si kahani khuli hai: link me ?s= wali, warna pichhli baar wali, warna pehli. */
export function useStory(): Story | undefined {
  const asked = useSearchParams().get("s");
  const stories = useStories().data?.stories;
  const found = stories?.find((s) => s.id === asked);
  useEffect(() => {
    if (found) rememberStory(found.id);
  }, [found]);
  if (asked) return found;
  let last: string | null = null;
  try {
    last = localStorage.getItem(LAST);
  } catch {}
  return stories?.find((s) => s.id === last) ?? stories?.[0];
}

export const useEpisodes = (storyId: string | undefined) =>
  useSWR<{ episodes: EpisodeMeta[] }, Failure>(storyId && `/api/stories/${storyId}/episodes`, get as never);
export const useEpisode = (id: string | null) =>
  useSWR<Episode, Failure>(id && `/api/episodes/${id}`, get as never, { revalidateOnFocus: false });
export const useNotes = (id: string | null) =>
  useSWR<{ notes: Note[] }, Failure>(id && `/api/episodes/${id}/notes`, get as never, {
    revalidateOnFocus: false,
  });
/** Kahaniyon aur episodes, dono ki list taazi karo (notes ki ginti dono me hai). */
export const refreshEpisodes = () =>
  mutate((key) => typeof key === "string" && key.startsWith("/api/stories"));

/* ---------- Device ---------- */

export type Device = "mobile" | "tablet" | "laptop";
const TABLET = "(min-width: 720px)";
const LAPTOP = "(min-width: 1180px)";
const device = (): Device =>
  matchMedia(LAPTOP).matches ? "laptop" : matchMedia(TABLET).matches ? "tablet" : "mobile";

export const useDevice = () =>
  useSyncExternalStore(
    (l) => {
      const lists = [matchMedia(TABLET), matchMedia(LAPTOP)];
      lists.forEach((m) => m.addEventListener("change", l));
      return () => lists.forEach((m) => m.removeEventListener("change", l));
    },
    device,
    () => "mobile" as Device,
  );

/* ---------- Padhne ki settings (isi device par save hoti hain) ---------- */

export type Theme = "day" | "dusk" | "night";
export interface Prefs {
  theme: Theme;
  size: number;
  font: "serif" | "sans";
}
export const SIZES = [-2, -1, 0, 1, 2, 3, 4];

export function readPrefs(): Prefs {
  const root = document.documentElement;
  return {
    theme: (root.dataset.theme as Theme) || "day",
    size: Number(root.dataset.size) || 0,
    font: root.dataset.font === "sans" ? "sans" : "serif",
  };
}

export function usePrefs() {
  const [prefs, setPrefs] = useState<Prefs>(readPrefs);
  const update = (patch: Partial<Prefs>) => {
    const next = { ...prefs, ...patch };
    const root = document.documentElement;
    root.dataset.theme = next.theme;
    root.dataset.size = String(next.size);
    root.dataset.font = next.font;
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute("content", getComputedStyle(root).getPropertyValue("--bar").trim());
    try {
      localStorage.setItem("prefs", JSON.stringify(next));
    } catch {}
    setPrefs(next);
  };
  return [prefs, update] as const;
}

/* ---------- Adhura likha hua text khoye nahi ---------- */

export const draft = {
  get(key: string): string | null {
    try {
      return localStorage.getItem("draft:" + key);
    } catch {
      return null;
    }
  },
  set(key: string, value: string | null) {
    try {
      if (value === null) localStorage.removeItem("draft:" + key);
      else localStorage.setItem("draft:" + key, value);
    } catch {}
  },
};

/* ---------- Copy, download, logout ---------- */

export async function copyText(text: string, done: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast(done);
  } catch {
    toast("Could not copy. Select the text and copy it yourself.", { bad: true });
  }
}

export function downloadText(name: string, text: string) {
  const url = URL.createObjectURL(new Blob(["\ufeff" + text], { type: "text/plain;charset=utf-8" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

export function hasDrafts(): boolean {
  try {
    return Object.keys(localStorage).some((k) => k.startsWith("draft:"));
  } catch {
    return false;
  }
}

/** Isi device par koi doosra login kare to pichhle wale ka kuch na dikhe. */
export async function welcome(userId: string) {
  let last: string | null = null;
  try {
    last = localStorage.getItem("user");
  } catch {}
  if (last && last !== userId) await forgetDevice();
  try {
    localStorage.setItem("user", userId);
  } catch {}
}

/** Is device par kabhi login nahi hua: server se poochne se pehle hi landing page dikha do. */
export function isNewVisitor(): boolean {
  try {
    return !localStorage.getItem("user");
  } catch {
    return false;
  }
}

export async function forgetDevice() {
  try {
    await caches.delete("data");
    for (const key of Object.keys(localStorage))
      if (key.startsWith("draft:") || key === "offline-revs" || key === LAST) localStorage.removeItem(key);
  } catch {}
}

export async function logout() {
  await call("/api/auth/logout", "POST");
  await forgetDevice();
  try {
    localStorage.removeItem("user");
  } catch {}
  location.replace("/welcome");
}

/** Khuli hui kahani ke sare episodes chupchap is device par rakh leta hai, taaki bina internet ke padh sako. */
export async function keepOffline(storyId: string, episodes: EpisodeMeta[]) {
  if (!navigator.serviceWorker || !navigator.onLine) return;
  if (!navigator.serviceWorker.controller) {
    // Pehli baar app khula hai: offline wala hissa taiyar hone tak ruko, phir ye teen bhi rakh lo.
    await new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", r, { once: true }));
    await Promise.all([call("/api/me"), call("/api/stories"), call(`/api/stories/${storyId}/episodes`)]).catch(() => {});
  }
  let have: Record<string, string> = {};
  try {
    have = JSON.parse(localStorage.getItem("offline-revs") ?? "{}");
  } catch {}
  for (const e of episodes) {
    const stamp = `${e.rev}.${e.notesRev}`;
    const urls = [`/api/episodes/${e.id}`, `/api/episodes/${e.id}/notes`];
    try {
      // Sirf stamp kaafi nahi: login khatam hone par ya browser ki safai me copy mit chuki ho sakti hai.
      const stored = await Promise.all(urls.map((url) => caches.match(url, { cacheName: "data" })));
      if (have[e.id] === stamp && stored.every(Boolean)) continue;
      const got = await Promise.all(urls.map((url) => call(url)));
      // Beech me net chala gaya to purani copy aati hai. Use naya maan kar stamp nahi lagana.
      if (got.some((data) => fromCache.has(data))) return;
      have[e.id] = stamp;
      localStorage.setItem("offline-revs", JSON.stringify(have));
    } catch {
      return;
    }
  }
}
