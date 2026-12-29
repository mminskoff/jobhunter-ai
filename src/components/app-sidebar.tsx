"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Briefcase, Building2, Flag, GraduationCap, HeartHandshake, KanbanSquare, LayoutDashboard, Mail, Menu, Plus, Settings, UserRound, Users, X } from "lucide-react";
import { BrandMark } from "./brand-mark";
import { SearchBox } from "./search-box";
import { ProfileSwitcher, type SwitcherProfile } from "./profile-switcher";
import { AccountLine } from "./account-line";
import { cn } from "cn";

const GROUPS: { label: string; items: { href: string; label: string; icon: React.ComponentType<{ className?: string }> }[] }[] = [
  {
    label: "Find",
    items: [
      { href: "/", label: "Overview", icon: LayoutDashboard },
      { href: "/jobs", label: "Jobs", icon: Briefcase },
      { href: "/companies", label: "Companies", icon: Building2 },
    ],
  },
  { label: "Get ready", items: [{ href: "/learn", label: "Learn", icon: GraduationCap }] },
  {
    label: "Apply",
    items: [
      { href: "/applications", label: "Applications", icon: KanbanSquare },
      { href: "/inbox", label: "Inbox", icon: Mail },
      { href: "/contacts", label: "Contacts", icon: Users },
    ],
  },
];

function isActive(path: string, href: string) {
  if (href === "/") return path === "/";
  if (href === "/jobs") return path === "/jobs" || (path.startsWith("/jobs/") && path !== "/jobs/new") || path.startsWith("/studio/"); // a tailored resume belongs to its job
  return path === href || path.startsWith(href + "/");
}

export function AppSidebar({ llm, spend, followUps = 0, profiles = [], activeProfile = "default", hosted = false, account = null, coaches = false, learn = false }: { coaches?: boolean; learn?: boolean; llm: boolean; spend: string | null; followUps?: number; profiles?: SwitcherProfile[]; activeProfile?: string; hosted?: boolean; account?: { email: string | null } | null }) {
  // Job email (Inbox) only works for your own profile on this Mac.
  const showInbox = !hosted && activeProfile === "default";
  const path = usePathname();
  const [open, setOpen] = useState(false); // phones only: the menu folds into a top bar
  const item = (href: string, label: string, Icon: React.ComponentType<{ className?: string }>) => {
    const active = isActive(path, href);
    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "group flex items-center gap-3 rounded-xl px-3 py-2 text-sm transition-colors",
          active ? "bg-sidebar-accent font-medium text-foreground" : "text-sidebar-foreground/80 hover:bg-sidebar-accent/70 hover:text-sidebar-accent-foreground",
        )}
      >
        <Icon className={cn("size-4 shrink-0", active ? "text-foreground" : "text-muted-foreground group-hover:text-foreground")} />
        {label}
        {href === "/applications" && followUps > 0 && (
          <span title={`${followUps} to follow up`} data-testid="sidebar-followups" className="ml-auto inline-flex items-center gap-1 rounded-full bg-warning-soft px-1.5 py-0.5 text-xs font-semibold text-warning">
            <Flag className="size-2.5 fill-current" />{followUps}
          </span>
        )}
      </Link>
    );
  };
  return (
    <nav className="flex w-full shrink-0 flex-col border-b bg-sidebar px-3 py-3 md:sticky md:border-r md:border-b-0 md:top-0 md:h-screen md:w-64 md:py-5" aria-label="Main">
      <div className="flex items-center justify-between md:mb-5">
      <Link href="/" className="flex items-center gap-3 px-2" onClick={() => setOpen(false)}>
        <BrandMark />
        <span className="leading-5">
          <span className="block text-base font-semibold tracking-[-0.02em] text-foreground">Sprung Back</span>
          <span className="block text-xs text-muted-foreground">{hosted ? "Beta" : "Local · private"}</span>
        </span>
      </Link>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="main-menu" className="inline-flex h-11 items-center gap-2 rounded-xl px-3 text-sm font-medium md:hidden">
        {open ? <X className="size-4" /> : <Menu className="size-4" />}{open ? "Close" : "Menu"}
      </button>
      </div>
      <div id="main-menu" className={cn("min-h-0 flex-1 flex-col md:flex", open ? "mt-3 flex" : "hidden")} onClick={(e) => { if ((e.target as HTMLElement).closest("a")) setOpen(false); }}>
      <ProfileSwitcher profiles={profiles} activeId={activeProfile} locked={hosted} />
      {account && profiles.length > 0 && <AccountLine email={account.email} />}
      <Link
        href="/jobs/new"
        className="mb-2 flex items-center gap-2 rounded-xl border border-sidebar-border bg-card px-3 py-2 text-sm font-medium text-foreground shadow-card transition-colors hover:bg-accent hover:text-accent-foreground"
      >
        <span className="grid size-5 place-items-center rounded-full bg-secondary text-foreground"><Plus className="size-3.5" /></span> Add job
      </Link>
      <SearchBox className="mb-6" key={path} />
      <div className="flex-1 space-y-5 overflow-y-auto">
        {GROUPS.filter((g) => learn || g.label !== "Get ready").map((g) => (
          <div key={g.label}>
            <div className="mb-1.5 px-3 text-xs font-medium tracking-wide text-muted-foreground uppercase">{g.label}</div>
            <div className="space-y-0.5">{g.items.filter((i) => showInbox || i.href !== "/inbox").map((i) => item(i.href, i.label, i.icon))}</div>
          </div>
        ))}
      </div>
      <div className="space-y-2 pt-3">
        {coaches && item("/coaches", "Coaches", HeartHandshake)}
        {item("/profile", "My profile", UserRound)}
        {item("/settings", "Settings", Settings)}
        <div className="mx-1 rounded-xl bg-card/70 px-3 py-2 text-xs leading-5 text-muted-foreground border">
          <span className={cn("mr-1.5 inline-block size-1.5 rounded-full align-middle", llm ? "bg-success" : "bg-secondary-hover")} />
          {llm ? "AI on" : "AI off"}
          {spend && <span className="block" data-testid="sidebar-spend">API this month: {spend}</span>}
        </div>
      </div>
      </div>
    </nav>
  );
}
