"use client";

import { Ellipsis, LogOut, UserRound } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { hasDrafts, logout, toastError, useTeam } from "@/lib/client";
import { Confirm, Face, Sheet } from "./ui";

/** Log out har jagah ek jaisa: device par adhura likha text ho to pehle poochta hai. */
export function useLogout() {
  const [asking, setAsking] = useState(false);
  const leave = () => void logout().catch(toastError);
  return {
    start: () => (hasDrafts() ? setAsking(true) : leave()),
    confirm: asking && (
      <Confirm
        title="Unsaved work will be lost"
        text="Some of your writing on this device has not been saved. Logging out will delete it."
        action="Log out anyway"
        onClose={() => setAsking(false)}
        onYes={leave}
      />
    ),
  };
}

/** Menu ke neeche apna naam: dabane par profile aur log out. */
export function Account() {
  const { me } = useTeam();
  const [open, setOpen] = useState(false);
  const { start, confirm } = useLogout();
  return (
    <>
      <button type="button" className="side-foot" aria-label={`Account: ${me.name}`} aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <Face person={me} />
        <span className="name">{me.name}</span>
        <Ellipsis size={20} aria-hidden />
      </button>
      {open && (
        <Sheet title={me.name} onClose={() => setOpen(false)}>
          <div className="menu">
            <Link href="/me" onClick={() => setOpen(false)}>
              <UserRound size={21} /> Profile
            </Link>
            <button type="button" onClick={() => { setOpen(false); start(); }}>
              <LogOut size={21} /> Log out
            </button>
          </div>
        </Sheet>
      )}
      {confirm}
    </>
  );
}
