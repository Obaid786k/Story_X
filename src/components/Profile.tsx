"use client";

import { Download, LogOut } from "lucide-react";
import { useState } from "react";
import { call, messageOf, toast, toastError, useBoot, useTeam } from "@/lib/client";
import { useLogout } from "./Account";
import { TextSettings } from "./reader/TextSettings";
import { useInstall } from "./ServiceWorker";
import { Face } from "./ui";

export function Profile() {
  const { me } = useTeam();
  const { mutate } = useBoot();
  const [name, setName] = useState(me.name);
  const { start, confirm } = useLogout();

  async function saveName(e: React.FormEvent) {
    e.preventDefault();
    try {
      await call("/api/me", "PATCH", { name });
      await mutate();
      toast("Name saved");
    } catch (err) {
      toastError(err);
    }
  }

  return (
    <div className="page">
      <div className="page-head">
        <div className="row">
          <Face person={me} />
          <div>
            <h2>{me.name}</h2>
            <p>
              {me.username} {me.role === "admin" && "(Admin)"}
            </p>
          </div>
        </div>
        <button type="button" className="btn" onClick={start}>
          <LogOut size={19} /> Log out
        </button>
      </div>
      {confirm}
      <div className="profile">
        <section className="block">
          <h2>Reading settings</h2>
          <TextSettings />
        </section>
        <Install />
        <section className="block">
          <h2>Your name</h2>
          <form onSubmit={saveName}>
            <label className="field">
              <span>This is the name your team sees</span>
              <input className="input" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
            </label>
            <button type="submit" className="btn" disabled={!name.trim() || name.trim() === me.name} style={{ justifySelf: "start" }}>
              Save name
            </button>
          </form>
        </section>
        <Password />
      </div>
    </div>
  );
}

function Install() {
  const install = useInstall();
  const [mode] = useState(() => {
    if (matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone) return "done";
    const apple = /iPad|iPhone/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    return apple ? "apple" : "other";
  });
  return (
    <section className="block">
      <h2>Install the app</h2>
      <div className="stack">
        {mode === "done" ? (
          <p>The app is installed on this device.</p>
        ) : install ? (
          <button type="button" className="btn main" style={{ justifySelf: "start" }} onClick={() => void install()}>
            <Download size={19} /> Install
          </button>
        ) : mode === "apple" ? (
          <p>In Safari, tap the Share button, then choose “Add to Home Screen”.</p>
        ) : (
          <p>In the browser menu (⋮), choose “Install app” or “Add to Home screen”.</p>
        )}
        <p style={{ color: "var(--ink-2)" }}>
          Episodes are saved on this device automatically, so you can read them offline. You need to be online to make changes.
        </p>
      </div>
    </section>
  );
}

function Password() {
  const { mutate } = useBoot();
  const [old, setOld] = useState("");
  const [fresh, setFresh] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await call("/api/me", "PATCH", { password: old, newPassword: fresh });
      setOld("");
      setFresh("");
      await mutate();
      toast("Password changed. Your other devices have been logged out.");
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="block">
      <h2>Change password</h2>
      <form onSubmit={save}>
        <label className="field">
          <span>Current password</span>
          <input className="input" type="password" autoComplete="current-password" required value={old} onChange={(e) => setOld(e.target.value)} />
        </label>
        <label className="field">
          <span>New password</span>
          <input className="input" type="password" autoComplete="new-password" required minLength={8} value={fresh} onChange={(e) => setFresh(e.target.value)} />
          <small>At least 8 characters</small>
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn" disabled={busy} style={{ justifySelf: "start" }}>
          Change password
        </button>
      </form>
    </section>
  );
}
