"use client";

import { useEffect, useSyncExternalStore } from "react";

interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let installEvent: InstallEvent | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

/** npm run dev: isi address par pehle chale build ka worker purani CSS aur JS deta rehta hai, use hata do. */
async function dropOldWorker() {
  try {
    for (const old of await navigator.serviceWorker.getRegistrations()) await old.unregister();
    await Promise.all([caches.delete("files-v1"), caches.delete("pages-v2")]);
  } catch {}
}

export function ServiceWorker() {
  useEffect(() => {
    const keep = (e: Event) => {
      e.preventDefault();
      installEvent = e as InstallEvent;
      emit();
    };
    const done = () => {
      installEvent = null;
      emit();
    };
    window.addEventListener("beforeinstallprompt", keep);
    window.addEventListener("appinstalled", done);
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js", { updateViaCache: "none" }).catch(() => {});
    if (process.env.NODE_ENV === "development") void dropOldWorker();
    return () => {
      window.removeEventListener("beforeinstallprompt", keep);
      window.removeEventListener("appinstalled", done);
    };
  }, []);
  return null;
}

/** Browser install karne de raha ho tabhi function milta hai, warna null. */
export function useInstall() {
  const event = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => void listeners.delete(l);
    },
    () => installEvent,
    () => null,
  );
  return event
    ? async () => {
        await event.prompt();
        await event.userChoice;
        installEvent = null;
        emit();
      }
    : null;
}
