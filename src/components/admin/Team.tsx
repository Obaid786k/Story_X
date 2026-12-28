"use client";

import { Copy } from "lucide-react";
import { useState } from "react";
import useSWR from "swr";
import { call, copyText, messageOf, toast, toastError, useBoot, useTeam } from "@/lib/client";
import { APP_NAME } from "@/lib/brand";
import { ago } from "@/lib/labels";
import type { Role, TeamUser } from "@/lib/types";
import { Face, Segments, Sheet } from "../ui";

/** Bolkar batane layak password: 0/O aur 1/l jaise milte-julte akshar nahi. */
function makePassword(): string {
  const set = "abcdefghjkmnpqrstuvwxyz23456789";
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return [...bytes].map((b) => set[b % set.length]).join("");
}

export function Team() {
  const { me } = useTeam();
  const boot = useBoot();
  const { data, error, mutate } = useSWR("/api/users", (url: string) => call<{ users: TeamUser[] }>(url));
  const [handover, setHandover] = useState<{ name: string; username: string; password: string } | null>(null);
  const [editing, setEditing] = useState<TeamUser | null>(null);

  const refresh = () => Promise.all([mutate(), boot.mutate()]);

  return (
    <div className="admin-two">
      <section className="block">
        <h2>Team</h2>
        {!data && <p className={error ? "form-error" : "loading"}>{error ? messageOf(error) : "Loading…"}</p>}
        <ul className="team">
          {data?.users.map((u) => (
            <li key={u.id} className={u.active ? undefined : "off"}>
              <Face person={u} />
              <div>
                <b>{u.name}</b> {u.role === "admin" && "(Admin)"}
                <small>
                  {u.username}
                  {!u.active ? ", account disabled" : u.lastSeenAt ? `, last seen: ${ago(u.lastSeenAt)}` : ", has not logged in yet"}
                </small>
              </div>
              {u.id !== me.id && (
                <button type="button" className="btn small" onClick={() => setEditing(u)}>
                  Edit
                </button>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section className="block">
        <h2>Add a member</h2>
        {handover && (
          <div
            className="handover"
            style={{ marginBottom: 20 }}
            key={handover.password}
            ref={(el) => void el?.scrollIntoView({ block: "nearest" })}
          >
            <b>Send this to {handover.name}. The password will not be shown again.</b>
            <pre>{handoverText(handover)}</pre>
            <div className="row">
              <button type="button" className="btn small" onClick={() => copyText(handoverText(handover), "Login details copied")}>
                <Copy size={16} /> Copy login details
              </button>
              <button type="button" className="btn plain small" onClick={() => setHandover(null)}>
                Done
              </button>
            </div>
          </div>
        )}
        <AddMember
          onAdded={(login) => {
            setHandover(login);
            void refresh();
          }}
        />
      </section>

      {editing && (
        <EditMember
          user={editing}
          onClose={() => setEditing(null)}
          onDone={(password) => {
            if (password) setHandover({ name: editing.name, username: editing.username, password });
            setEditing(null);
            void refresh();
          }}
        />
      )}
    </div>
  );
}

const handoverText = (h: { username: string; password: string }) =>
  `${APP_NAME}: ${location.origin}\nUsername: ${h.username}\nPassword: ${h.password}`;

function AddMember({ onAdded }: { onAdded: (login: { name: string; username: string; password: string }) => void }) {
  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState(makePassword);
  const [role, setRole] = useState<Role>("member");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { user } = await call<{ user: TeamUser }>("/api/users", "POST", { name, username, password, role });
      onAdded({ name: user.name, username: user.username, password });
      setName("");
      setUsername("");
      setPassword(makePassword());
      setRole("member");
    } catch (err) {
      setError(messageOf(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={add} autoComplete="off">
      <label className="field">
        <span>Name</span>
        <input className="input" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
      </label>
      <label className="field">
        <span>Username</span>
        <input
          className="input"
          required
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder="e.g. neha"
          value={username}
          onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g, ""))}
        />
        <small>Lowercase letters and numbers, no spaces</small>
      </label>
      <label className="field">
        <span>Password</span>
        <input
          className="input"
          required
          minLength={8}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        <small>Generated automatically. You can change it, and the member can set their own later.</small>
      </label>
      <div className="field">
        <span>Permissions</span>
        <Segments<Role>
          label="Role"
          value={role}
          onChange={setRole}
          options={[
            { value: "member", label: "Member" },
            { value: "admin", label: "Admin" },
          ]}
        />
        <small>{role === "admin" ? "Everything, including uploads and managing the team" : "Read, edit and add notes"}</small>
      </div>
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
      <button type="submit" className="btn main" disabled={busy} style={{ justifySelf: "start" }}>
        Add member
      </button>
    </form>
  );
}

function EditMember({ user, onClose, onDone }: { user: TeamUser; onClose: () => void; onDone: (password?: string) => void }) {
  const [busy, setBusy] = useState(false);
  async function save(patch: Record<string, unknown>, done: string, password?: string) {
    setBusy(true);
    try {
      await call(`/api/users/${user.id}`, "PATCH", patch);
      toast(done);
      onDone(password);
    } catch (err) {
      toastError(err);
      setBusy(false);
    }
  }
  return (
    <Sheet title={user.name} onClose={onClose}>
      <div className="menu">
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            const password = makePassword();
            void save({ password }, "New password created", password);
          }}
        >
          Create new password
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            save(
              { role: user.role === "admin" ? "member" : "admin" },
              user.role === "admin" ? "Now a member" : "Now an admin",
            )
          }
        >
          {user.role === "admin" ? "Change to member" : "Make admin"}
        </button>
        <button
          type="button"
          className={user.active ? "danger" : undefined}
          disabled={busy}
          onClick={() => save({ active: !user.active }, user.active ? "Account disabled" : "Account enabled")}
        >
          {user.active ? "Disable account (logs them out now)" : "Enable account"}
        </button>
      </div>
    </Sheet>
  );
}
