"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Search } from "lucide-react";
import { cn } from "cn";

/** Search jobs, companies and job email. Press Enter to see results. */
export function SearchBox({ initial = "", className, size = "sm", autoFocus }: { initial?: string; className?: string; size?: "sm" | "lg"; autoFocus?: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState(initial);
  return (
    <form
      role="search"
      className={cn("relative", className)}
      onSubmit={(e) => {
        e.preventDefault();
        if (q.trim()) router.push(`/search?q=${encodeURIComponent(q.trim())}`);
      }}
    >
      <Search className={cn("pointer-events-none absolute top-1/2 -translate-y-1/2 text-muted-foreground", size === "lg" ? "left-4 size-4" : "left-3 size-3.5")} />
      <input
        type="search"
        value={q}
        autoFocus={autoFocus}
        onChange={(e) => setQ(e.target.value)}
        placeholder={size === "lg" ? "Search jobs, companies, and emails…" : "Search"}
        aria-label="Search jobs, companies, and emails"
        data-testid={size === "lg" ? "search-large" : "search-sidebar"}
        className={cn(
          "w-full border bg-card text-foreground shadow-card outline-none transition placeholder:text-muted-foreground focus:border-primary/40 focus:ring-[3px] focus:ring-ring/30",
          size === "lg" ? "h-12 rounded-2xl pr-4 pl-11 text-[15px]" : "h-9 rounded-xl pr-3 pl-8 text-[14px]",
        )}
      />
    </form>
  );
}
