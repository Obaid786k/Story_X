"use client";

import { useEffect, useRef, useState } from "react";
import { call, Failure, refreshEpisodes } from "@/lib/client";
import type { Live, LivePerson } from "@/lib/types";
import { readSelection, type Anchor } from "./marks";

/** Har kuch second me poochta hai ki kisi ne kuch badla kya, aur kaun-kaun yahan hai. */
export function useLive(
  episodeId: string,
  focus: { blockId: string | null; editing: boolean },
  onLive: (live: Live) => void,
  onRemoved: () => void,
) {
  const [people, setPeople] = useState<LivePerson[]>([]);
  const handler = useRef(onLive);
  handler.current = onLive;
  const removed = useRef(onRemoved);
  removed.current = onRemoved;
  const { blockId, editing } = focus;

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    let stopped = false;
    let lastTouch = Date.now();
    const touched = () => (lastTouch = Date.now());

    const tick = async () => {
      clearTimeout(timer);
      let wait = 15_000;
      if (!document.hidden && navigator.onLine) {
        try {
          const live = await call<Live>(`/api/episodes/${episodeId}/live`, "POST", { blockId, editing });
          if (stopped) return;
          setPeople((old) => (JSON.stringify(old) === JSON.stringify(live.people) ? old : live.people));
          handler.current(live);
          // Koi aur bhi yahan hai to jaldi-jaldi dekho; screen khuli chhod di ho to der se.
          wait = Date.now() - lastTouch > 180_000 ? 40_000 : live.people.length ? 5_000 : 12_000;
        } catch (err) {
          if (!stopped && err instanceof Failure && err.status === 404) return removed.current();
          wait = 20_000;
        }
      }
      if (!stopped) timer = setTimeout(tick, wait);
    };
    const wake = () => !document.hidden && void tick();
    const first = setTimeout(tick, 400);
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("pointerdown", touched);
    window.addEventListener("scroll", touched, { passive: true });
    window.addEventListener("keydown", touched);
    return () => {
      stopped = true;
      clearTimeout(timer);
      clearTimeout(first);
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("pointerdown", touched);
      window.removeEventListener("scroll", touched);
      window.removeEventListener("keydown", touched);
    };
  }, [episodeId, blockId, editing]);

  useEffect(
    () => () => void call(`/api/episodes/${episodeId}/live`, "DELETE", undefined, true).catch(() => {}),
    [episodeId],
  );
  return people;
}

/** Upar ki patli laal line, aur "kahan tak padha" save karna. */
export function useProgress(episodeId: string, ready: boolean, saving: boolean) {
  const bar = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!ready) return;
    let now: { pct: number; blockId: string | null } | null = null;
    let sent = -1;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const story = document.querySelector<HTMLElement>(".story");
      if (!story) return;
      const box = story.getBoundingClientRect();
      const pct = Math.min(100, Math.max(0, ((innerHeight - box.top) / box.height) * 100));
      bar.current?.style.setProperty("transform", `scaleX(${pct / 100})`);
      const line = [...story.querySelectorAll<HTMLElement>("[data-block]")].find(
        (p) => p.getBoundingClientRect().bottom > 90,
      );
      now = { pct: Math.round(pct), blockId: line?.dataset.block ?? null };
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(measure);
    };
    const send = async () => {
      if (!saving || !now || Math.abs(now.pct - sent) < 1 || !navigator.onLine) return;
      sent = now.pct;
      await call(`/api/episodes/${episodeId}/progress`, "PUT", now, true).catch(() => {});
    };
    // Itna chhota episode ki scroll hi nahi hota: khulte hi poora dikh gaya.
    if (document.documentElement.scrollHeight <= innerHeight + 4) measure();
    const onHide = () => document.hidden && void send();
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("visibilitychange", onHide);
    const timer = setInterval(send, 12_000);
    return () => {
      // Ghar wali list me "aage padho" turant sahi dikhe.
      void send().then(refreshEpisodes);
      cancelAnimationFrame(frame);
      clearInterval(timer);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("visibilitychange", onHide);
    };
  }, [episodeId, ready, saving]);
  return bar;
}

export function useTextSelection(enabled: boolean) {
  const [picked, setPicked] = useState<(Anchor & { rect: DOMRect }) | null>(null);
  useEffect(() => {
    if (!enabled) {
      setPicked(null);
      return;
    }
    let timer: ReturnType<typeof setTimeout>;
    const onChange = () => {
      clearTimeout(timer);
      // Thoda rukna zaroori hai: phone par button dabate hi selection hat jati hai.
      timer = setTimeout(() => setPicked(readSelection()), 220);
    };
    document.addEventListener("selectionchange", onChange);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("selectionchange", onChange);
    };
  }, [enabled]);
  return [picked, () => setPicked(null)] as const;
}

/** Mobile par neeche scroll karte hi upar-neeche ki patti chhup jati hai. */
export function useHidingBars(enabled: boolean) {
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    if (!enabled) {
      setHidden(false);
      return;
    }
    let last = window.scrollY;
    const onScroll = () => {
      const y = window.scrollY;
      const nearEnd = y + innerHeight > document.documentElement.scrollHeight - 160;
      if (y < 60 || nearEnd) setHidden(false);
      else if (Math.abs(y - last) > 8) setHidden(y > last);
      last = y;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, [enabled]);
  return [hidden, () => setHidden((h) => !h)] as const;
}
