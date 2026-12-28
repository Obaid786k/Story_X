"use client";

import { X } from "lucide-react";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";
import { dismissToast, useToasts } from "@/lib/client";
import { firstLetter, titleWidth } from "@/lib/text";
import type { Person } from "@/lib/types";

/** Bade title ka size CSS isi se tay karta hai (shell.css me --w). */
export const fitTitle = (title: string) => ({ "--w": titleWidth(title).toFixed(2) }) as CSSProperties;

export function Face({ person, small }: { person: Person; small?: boolean }) {
  return (
    <span className={small ? "face small" : "face"} data-c={person.color} title={person.name} aria-hidden>
      {firstLetter(person.name).toUpperCase() || "?"}
    </span>
  );
}

export function Segments<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (value: T) => void;
}) {
  return (
    <div className="segments" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Sheet({
  title,
  onClose,
  children,
  full,
  actions,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Mobile par poori screen (likhne ke liye). */
  full?: boolean;
  actions?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    document.documentElement.style.overflow = "hidden";
    // Phone ka back button dialog ko seedha band kar deta hai; app ko bhi pata chalna chahiye.
    const closed = () => !dialog.open && close.current();
    dialog.addEventListener("close", closed);
    return () => {
      dialog.removeEventListener("close", closed);
      document.documentElement.style.overflow = "";
      dialog.close();
    };
  }, []);

  // Keyboard khulne par likhne ki jagah aur button uske upar hi rahein (iPhone me zaroori).
  useEffect(() => {
    const view = window.visualViewport;
    if (!view) return;
    const fit = () => {
      const style = ref.current?.style;
      style?.setProperty("--vvh", `${view.height}px`);
      if (full) style?.setProperty("transform", `translateY(${view.offsetTop}px)`);
      else style?.setProperty("--kb", `${Math.max(0, innerHeight - view.height - view.offsetTop)}px`);
    };
    fit();
    view.addEventListener("resize", fit);
    view.addEventListener("scroll", fit);
    return () => {
      view.removeEventListener("resize", fit);
      view.removeEventListener("scroll", fit);
    };
  }, [full]);

  return (
    <dialog
      ref={ref}
      className={full ? "sheet full" : "sheet"}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onPointerDown={(e) => {
        if (e.target === ref.current) onClose();
      }}
    >
      <header className="sheet-head">
        <h2>{title}</h2>
        {actions}
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
          <X size={22} />
        </button>
      </header>
      {full ? children : <div className="sheet-body">{children}</div>}
    </dialog>
  );
}

export function Confirm({
  title,
  text,
  action,
  onYes,
  onClose,
}: {
  title: string;
  text: string;
  action: string;
  onYes: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet title={title} onClose={onClose}>
      <p>{text}</p>
      <div style={{ display: "flex", gap: 10, marginTop: 20, flexWrap: "wrap" }}>
        <button type="button" className="btn danger" onClick={onYes}>
          {action}
        </button>
        <button type="button" className="btn plain" onClick={onClose}>
          Cancel
        </button>
      </div>
    </Sheet>
  );
}

/** popover="manual" se toast khule hue sheet ke bhi upar dikhta hai. */
export function Toasts() {
  const list = useToasts();
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el?.showPopover) return;
    if (el.matches(":popover-open")) el.hidePopover();
    if (list.length) el.showPopover();
  }, [list]);
  return (
    <div className="toasts" ref={ref} popover="manual" role="status">
      {list.map((t) => (
        <div key={t.id} className={t.bad ? "toast bad" : "toast"}>
          <span>{t.text}</span>
          {t.action && (
            <button
              type="button"
              onClick={() => {
                dismissToast(t.id);
                t.action!.run();
              }}
            >
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
