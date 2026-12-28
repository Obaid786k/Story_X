"use client";

import { BookOpen, ChevronLeft, History, Library, MessageSquareText, Settings2, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { APP_NAME } from "@/lib/brand";
import {
  ALL_STORIES,
  isNewVisitor,
  messageOf,
  useBoot,
  useOnline,
  useShelf,
  useStories,
  useStory,
  useTeam,
  welcome,
} from "@/lib/client";
import { many } from "@/lib/labels";
import { firstLetter } from "@/lib/text";
import { Account } from "./Account";
import { fitTitle } from "./ui";

/** In pages par ek kahani khuli hoti hai. Baaki sab (list, admin, profile) poori app ke hain. */
const IN_STORY = ["/", "/story", "/notes", "/activity"];

export const Splash = () => <div className="splash">{APP_NAME}</div>;

/** Jo is device par pehli baar aaya hai use landing page dikhta hai, login page nahi. */
export function Shell({ children }: { children: ReactNode }) {
  const [newcomer] = useState(() => typeof window !== "undefined" && location.pathname === "/" && isNewVisitor());
  useEffect(() => {
    // Install kiye hue app me landing page nahi, seedha login.
    if (newcomer) location.replace(matchMedia("(display-mode: standalone)").matches ? "/login" : "/welcome");
  }, [newcomer]);
  return newcomer ? <Splash /> : <Loader>{children}</Loader>;
}

function Loader({ children }: { children: ReactNode }) {
  const boot = useBoot();
  const stories = useStories();
  if (!boot.data || !stories.data) {
    const error = boot.error ?? stories.error;
    if (error && error.status !== 401)
      return (
        <main className="page">
          <div className="empty">
            <h2>The app could not open</h2>
            <p>{messageOf(error)}</p>
            <button type="button" className="btn main" onClick={() => void Promise.all([boot.mutate(), stories.mutate()])}>
              Try again
            </button>
          </div>
        </main>
      );
    return <Splash />;
  }
  return <Frame>{children}</Frame>;
}

function Offline() {
  return useOnline() ? null : (
    <div className="offline" role="status">
      You are offline. You can read, but changes will not be saved.
    </div>
  );
}

function Frame({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { me, isAdmin } = useTeam();
  const stories = useStories().data!.stories;
  const story = useStory();
  const frame = useRef<HTMLDivElement>(null);
  useEffect(() => void welcome(me.id), [me.id]);

  /** Kahani ka naam, cover aur menu sirf uske andar. Bahar app ka naam dikhta hai. */
  const shelf = useShelf() && path === "/";
  const current = shelf || !IN_STORY.includes(path) ? undefined : path === "/" ? stories[0] : story;
  const cover = current?.cover ?? "haldi";

  // Phone ke status bar ka rang bhi kahani ke cover jaisa.
  useEffect(() => {
    const color = frame.current && getComputedStyle(frame.current).getPropertyValue("--cover").trim();
    if (color) document.querySelector('meta[name="theme-color"]')?.setAttribute("content", color);
  }, [cover, path]);

  // Padhte waqt sirf kahani dikhe, app ka menu nahi.
  if (path === "/read")
    return (
      <>
        <Offline />
        {children}
      </>
    );

  const at = current ? `?s=${current.id}` : "";
  const title = current?.title ?? APP_NAME;
  const links = [
    ...(current
      ? [
          { href: "/story" + at, label: "Story", Icon: BookOpen },
          { href: "/notes" + at, label: "Notes", Icon: MessageSquareText, count: current.openNotes },
          { href: "/activity" + at, label: "Activity", Icon: History },
        ]
      : [{ href: ALL_STORIES, label: "Stories", Icon: Library }]),
    ...(isAdmin ? [{ href: "/admin" + at, label: "Admin", Icon: Settings2 }] : []),
    { href: "/me", label: "Profile", Icon: UserRound },
  ];
  const here = shelf ? ALL_STORIES : path === "/" ? "/story" : path;
  return (
    <div className="shell" data-cover={cover} ref={frame}>
      <Offline />
      <aside className="side" style={{ gridColumn: 1 }}>
        <Link href={ALL_STORIES} className="side-title" aria-label={current ? `All stories, now in ${title}` : APP_NAME}>
          <span className="short">{firstLetter(title)}</span>
          <span className="long" style={fitTitle(title)}>
            {current && (
              <span className="all">
                <ChevronLeft size={18} /> All stories
              </span>
            )}
            {title}
            {current?.tagline && <small>{current.tagline}</small>}
          </span>
        </Link>
        <nav className="nav" aria-label="Menu">
          {links.map(({ href, label, Icon, count }) => (
            <Link key={label} href={href} aria-current={href.replace(at, "") === here ? "page" : undefined}>
              <Icon size={22} />
              <span>{label}</span>
              {!!count && (
                <span className="badge" aria-label={many(count, "open note")}>
                  {count > 99 ? "99+" : count}
                </span>
              )}
            </Link>
          ))}
        </nav>
        <Account />
      </aside>
      <main className="shell-main">{children}</main>
    </div>
  );
}
