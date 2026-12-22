"use client";
import Link from "next/link";
import { useState } from "react";
import { LogOut, ShieldCheck } from "lucide-react";
import { api } from "./client";

/** Under your name in the menu: add a login, or see which one you're using and log out. */
export function AccountLine({ email }: { email: string | null }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!email)
    return (
      <Link href="/signup" className="mb-3 flex items-start gap-2 rounded-xl bg-primary/10 px-3 py-2 text-[13px] leading-snug font-medium text-primary hover:bg-primary/15" data-testid="add-login">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />Add a login so you don&apos;t lose your profile
      </Link>
    );
  const logOut = async () => {
    setBusy(true); setFailed(false);
    try { await api("/api/account/logout"); window.location.assign("/login"); }
    catch { setBusy(false); setFailed(true); }
  };
  return (
    <div className="mb-3 px-2 text-[12px] text-muted-foreground">
      <span className="block truncate" title={email} data-testid="account-email">{email}</span>
      <button type="button" onClick={logOut} disabled={busy} className="mt-0.5 inline-flex min-h-6 items-center gap-1.5 rounded font-medium text-foreground hover:text-primary" data-testid="log-out">
        <LogOut className="size-3.5" aria-hidden />{busy ? "Logging out…" : "Log out"}
      </button>
      {failed && <span role="alert" className="block text-red-700">That didn&apos;t work. Try again.</span>}
    </div>
  );
}
