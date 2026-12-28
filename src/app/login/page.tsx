"use client";

import "@/styles/landing.css";
import { ChevronLeft, Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { APP_NAME } from "@/lib/brand";
import { call, messageOf, welcome } from "@/lib/client";
import type { Me } from "@/lib/types";

/** Login ke baad kahan jana hai. Sirf isi app ke andar. */
function nextPage(): string {
  const next = new URLSearchParams(location.search).get("next") ?? "/";
  return /^\/(?![/\\])/.test(next) ? next : "/";
}

export default function Login() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Pehle se login ho to form dikhane ki zaroorat nahi.
  useEffect(() => {
    call<{ me: Me }>("/api/me")
      .then(async ({ me }) => {
        await welcome(me.id);
        location.replace(nextPage());
      })
      .catch(() => {});
  }, []);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { me } = await call<{ me: Me }>("/api/auth/login", "POST", { username, password });
      await welcome(me.id);
      location.replace(nextPage());
    } catch (err) {
      setError(messageOf(err));
      setBusy(false);
    }
  }

  return (
    <main className="signin">
      <header className="signin-cover">
        <Link href="/welcome">
          <ChevronLeft size={20} /> Back
        </Link>
        <h1 lang="hi">{APP_NAME}</h1>
        <p lang="hi">टीम के साथ कहानी पढ़ो, बदलो और नोट लगाओ</p>
      </header>
      {/* post: JavaScript load hone se pehle submit ho to password address bar me na jaye. */}
      <form method="post" onSubmit={submit}>
        <h2>Log in</h2>
        <label className="field">
          <span>Username</span>
          <input
            className="input"
            name="username"
            autoComplete="username"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
          />
        </label>
        <label className="field">
          <span>Password</span>
          <span className="password">
            <input
              className="input"
              name="password"
              type={show ? "text" : "password"}
              autoComplete="current-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <button
              type="button"
              className="icon-btn"
              onClick={() => setShow(!show)}
              aria-label={show ? "Hide password" : "Show password"}
            >
              {show ? <EyeOff size={20} /> : <Eye size={20} />}
            </button>
          </span>
        </label>
        {error && (
          <p className="form-error" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="btn main" disabled={busy}>
          {busy ? "Logging in…" : "Log in"}
        </button>
        <p style={{ color: "var(--ink-2)" }}>No account, or forgot your password? Ask your admin.</p>
      </form>
    </main>
  );
}
