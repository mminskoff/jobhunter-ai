"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Briefcase, Building2, FileText, KanbanSquare, LayoutDashboard, Plus, Settings } from "lucide-react";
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
  {
    label: "Apply",
    items: [
      { href: "/studio", label: "Resume Studio", icon: FileText },
      { href: "/applications", label: "Applications", icon: KanbanSquare },
    ],
  },
];

function isActive(path: string, href: string) {
  if (href === "/") return path === "/";
  if (href === "/jobs") return path === "/jobs" || (path.startsWith("/jobs/") && path !== "/jobs/new");
  return path === href || path.startsWith(href + "/");
}

export function AppSidebar({ llm, spend }: { llm: boolean; spend: string | null }) {
  const path = usePathname();
  const item = (href: string, label: string, Icon: React.ComponentType<{ className?: string }>) => {
    const active = isActive(path, href);
    return (
      <Link
        key={href}
        href={href}
        aria-current={active ? "page" : undefined}
        className={cn(
          "group flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[14px] transition-colors",
          active ? "bg-sidebar-accent font-medium text-sidebar-accent-foreground" : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
        )}
      >
        <Icon className={cn("size-4 shrink-0", active ? "text-primary" : "text-muted-foreground group-hover:text-foreground")} />
        {label}
      </Link>
    );
  };
  return (
    <nav className="sticky top-0 flex h-screen w-60 shrink-0 flex-col border-r border-sidebar-border bg-sidebar px-3 py-5" aria-label="Main">
      <Link href="/" className="mb-5 flex items-center gap-2.5 px-1.5">
        <span className="grid size-8 place-items-center rounded-lg bg-primary text-primary-foreground">
          <Briefcase className="size-4" />
        </span>
        <span className="leading-tight">
          <span className="block font-serif text-[17px] font-medium tracking-tight text-foreground" style={{ fontFamily: "ui-serif, \"New York\", Georgia, serif" }}>JobHunter</span>
          <span className="block text-[11px] text-muted-foreground">Local · private</span>
        </span>
      </Link>
      <Link
        href="/jobs/new"
        className="mb-6 flex items-center justify-center gap-1.5 rounded-lg bg-primary px-3 py-2 text-[14px] font-medium text-primary-foreground transition-colors hover:bg-primary/90"
      >
        <Plus className="size-3.5" /> Add job
      </Link>
      <div className="flex-1 space-y-5 overflow-y-auto">
        {GROUPS.map((g) => (
          <div key={g.label}>
            <div className="mb-1 px-2.5 text-xs font-medium text-muted-foreground">{g.label}</div>
            <div className="space-y-0.5">{g.items.map((i) => item(i.href, i.label, i.icon))}</div>
          </div>
        ))}
      </div>
      <div className="space-y-2 border-t pt-3">
        {item("/settings", "Settings", Settings)}
        <div className="px-2.5 text-[11px] leading-relaxed text-muted-foreground">
          <span className={cn("mr-1.5 inline-block size-1.5 rounded-full align-middle", llm ? "bg-emerald-500" : "bg-stone-300")} />
          {llm ? "AI on" : "AI off · deterministic"}
          {spend && <span className="block" data-testid="sidebar-spend">API this month: {spend}</span>}
        </div>
      </div>
    </nav>
  );
}
