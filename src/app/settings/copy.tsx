"use client";
import { useState } from "react";

/** Inline monospace text with a Copy button (for addresses and paths the browser can't link to). */
export function CopyText({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <span className="inline-flex max-w-full items-center gap-1 align-middle">
      <code className="truncate rounded bg-muted px-1.5 py-0.5 text-xs">{text}</code>
      <button type="button" className="rounded px-1.5 text-xs text-primary hover:bg-accent" onClick={async () => { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); }}>
        {copied ? "Copied" : "Copy"}
      </button>
    </span>
  );
}
