"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, PanelRight, X } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { api } from "@/components/client";
import { ACTION_LABELS, STARTERS, canvasNote, canvasTitle, describeCanvas, type Action, type CanvasView, type Reply } from "@/lib/bounce/types";
import { Canvas } from "./canvas";
import { Spring } from "./spring";

interface Message { id: number; from: "you" | "bounce"; text: string; canvas?: CanvasView; next?: Action[]; /** The question to send again. */ retry?: string }

const HIDDEN_ON = ["/welcome", "/login", "/signup", "/forgot-password", "/reset-password"];

/** The helper: a button on every page, a chat, and a canvas beside it for what it looked up.
    The suggested buttons are free look-ups; typed questions use AI. Chats aren't saved. */
export function Bounce() {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const [canvas, setCanvas] = useState<CanvasView | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [back, setBack] = useState<CanvasView | null>(null); // the list a job was opened from
  const [thinking, setThinking] = useState(false);
  const [text, setText] = useState("");
  const input = useRef<HTMLTextAreaElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const nextId = useRef(0);

  // Going to another page puts the canvas away, so the page can be seen. The chat stays open.
  const [lastPath, setLastPath] = useState(path);
  if (path !== lastPath) { setLastPath(path); setCanvas(null); setBack(null); }

  useEffect(() => { if (open) input.current?.focus(); }, [open]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [messages, thinking, canvas]);

  // While the canvas is up it covers the page, so keep the keyboard out of what's behind it.
  const covering = open && canvas !== null;
  useEffect(() => {
    const main = document.querySelector("main");
    main?.toggleAttribute("inert", covering);
    return () => main?.removeAttribute("inert");
  }, [covering]);

  if (HIDDEN_ON.some((p) => path === p || path.startsWith(`${p}/`))) return null;

  function close() {
    setOpen(false);
    setCanvas(null);
    requestAnimationFrame(() => button.current?.focus());
  }
  function closeCanvas() {
    setCanvas(null);
    requestAnimationFrame(() => input.current?.focus());
  }
  const say = (m: Omit<Message, "id">) => setMessages((all) => [...all, { id: nextId.current++, ...m }]);
  function show(view: CanvasView, from: CanvasView | null = null) {
    setCanvas(view);
    setBack(from);
  }

  async function send(shown: string, body: object, retry?: string) {
    if (thinking) return;
    say({ from: "you", text: shown });
    setThinking(true);
    try {
      const r = await api<Reply>("/api/bounce", "POST", body);
      say({ from: "bounce", ...r });
      // On a phone there's room for one at a time, so the answer stays up and its card opens the canvas.
      if (r.canvas && window.matchMedia("(min-width: 1024px)").matches) show(r.canvas);
    } catch (e) {
      say({ from: "bounce", text: (e as Error).message, next: STARTERS, retry });
    } finally {
      setThinking(false);
    }
  }
  const press = (a: Exclude<Action, "job">) => send(ACTION_LABELS[a], { action: a });
  function ask(question: string) {
    const q = question.trim();
    if (!q || thinking) return;
    setText("");
    // On a phone, go back to the chat to see the answer.
    if (canvas && !window.matchMedia("(min-width: 1024px)").matches) setCanvas(null);
    const history = messages.filter((m) => m.text).slice(-8).map((m) => ({ from: m.from, text: m.text.slice(0, 4000) }));
    const seen = canvas ?? messages.findLast((m) => m.canvas)?.canvas;
    void send(q, { question: q, history, showing: seen && describeCanvas(seen) }, q);
  }
  /** Opens a job in the canvas without adding to the chat. */
  async function openJob(id: string) {
    try {
      const r = await api<Reply>("/api/bounce", "POST", { action: "job", id });
      if (r.canvas) show(r.canvas, canvas);
    } catch (e) {
      say({ from: "bounce", text: (e as Error).message, next: STARTERS });
    }
  }
  async function reloadToday() {
    const r = await api<Reply>("/api/bounce", "POST", { action: "today" }).catch(() => null);
    if (r) setCanvas(r.canvas ?? null);
  }

  if (!open) {
    return (
      <Button ref={button} size="lg" onClick={() => setOpen(true)} data-testid="bounce-open" className="fixed right-4 bottom-4 z-40 h-12 gap-2 pr-5 pl-4 text-[15px] shadow-[0_8px_24px_-6px_rgb(107_78_255/0.6)] md:right-6 md:bottom-6">
        <Spring className="size-5" /> Ask Bounce
      </Button>
    );
  }

  const last = messages.at(-1);
  const choices = (thinking ? [] : last ? last.next ?? [] : STARTERS).filter((a) => a !== "job");
  return (
    <aside
      aria-label="Bounce"
      data-testid="bounce"
      onKeyDown={(e) => { if (e.key === "Escape") { if (canvas) closeCanvas(); else close(); } }}
      className={cn(
        "fixed inset-0 z-50 flex bg-background",
        canvas ? "lg:left-64" : "md:inset-auto md:right-6 md:bottom-6 md:h-[min(42rem,calc(100vh-3rem))] md:w-[25rem] md:overflow-hidden md:rounded-2xl md:border md:shadow-[0_24px_64px_-16px_rgb(28_20_80/0.35)]",
      )}
    >
      <section aria-label="Chat with Bounce" className={cn("w-full min-w-0 flex-col bg-card", canvas ? "hidden border-r lg:flex lg:w-[22.5rem] lg:shrink-0 xl:w-[26rem]" : "flex")}>
        <header className="flex h-16 shrink-0 items-center gap-2 border-b px-4">
          <span className="grid size-9 place-items-center rounded-xl bg-accent text-primary"><Spring className="size-5" /></span>
          <h2>Bounce</h2>
          <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-[11px] font-medium text-accent-foreground">Beta</span>
          <Button variant="ghost" size="icon" className="ml-auto size-11 md:size-9" aria-label="Close Bounce" onClick={close}><X /></Button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5" role="log" aria-label="Messages">
          {messages.length === 0 && (
            <div className="space-y-1.5">
              <p className="text-lg font-semibold tracking-tight">Hi, I&apos;m Bounce.</p>
              <p className="text-sm text-muted-foreground">I can look through your jobs and applications, and help you decide what to do next. I can&apos;t change anything or apply for you.</p>
              <p className="text-sm text-muted-foreground">The buttons below are free. Questions you type use AI.</p>
            </div>
          )}
          <ul className="space-y-5">
            {messages.map((m) => (
              <li key={m.id} className={m.from === "you" ? "flex justify-end" : "space-y-3"}>
                <span className="sr-only">{m.from === "you" ? "You: " : "Bounce: "}</span>
                <p className={cn("text-[15px] leading-relaxed whitespace-pre-line", m.from === "you" && "max-w-[85%] rounded-2xl rounded-br-md bg-accent px-4 py-2.5 text-accent-foreground")}>{m.text}</p>
                {m.canvas && <CanvasCard view={m.canvas} showing={canvas === m.canvas} onOpen={() => show(m.canvas!)} />}
                {m.retry && <Button variant="outline" size="sm" onClick={() => ask(m.retry!)} disabled={thinking}>Try again</Button>}
              </li>
            ))}
          </ul>
          {thinking && <p className="mt-5 flex items-center gap-2 text-sm text-muted-foreground"><Spring hop className="size-5 text-primary" /> Thinking…</p>}
          <div ref={end} />
        </div>

        <div className="shrink-0 space-y-3 border-t p-4">
          {choices.length > 0 && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Things to ask">
              {choices.map((c) => <Button key={c} variant="outline" size="sm" className="h-auto min-h-9 py-1.5 text-left text-[13px] whitespace-normal" onClick={() => void press(c)}>{ACTION_LABELS[c]}</Button>)}
            </div>
          )}
          <form onSubmit={(e) => { e.preventDefault(); ask(text); }} className="flex items-end gap-2 rounded-2xl border border-input bg-background p-1.5 pl-3.5 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/50">
            <label htmlFor="bounce-input" className="sr-only">Ask Bounce</label>
            <textarea
              id="bounce-input" ref={input} rows={1} value={text} placeholder="Ask Bounce" maxLength={1000}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); ask(text); } }}
              className="field-sizing-content max-h-32 min-h-9 flex-1 resize-none bg-transparent py-1.5 text-base outline-none placeholder:text-muted-foreground"
            />
            <Button type="submit" size="icon" aria-label="Send" disabled={!text.trim() || thinking}><ArrowUp /></Button>
          </form>
        </div>
      </section>
      {canvas && (
        <Canvas
          view={canvas} busy={thinking} onClose={closeCanvas} onJob={(id) => void openJob(id)} onAsk={ask} onChanged={() => void reloadToday()}
          onBack={back ? () => show(back) : undefined} backLabel={back ? canvasTitle(back) : undefined}
        />
      )}
    </aside>
  );
}

function CanvasCard({ view, showing, onOpen }: { view: CanvasView; showing: boolean; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} aria-pressed={showing} className={cn("flex w-full items-center gap-3 rounded-2xl border bg-background p-3 text-left transition-colors outline-none hover:border-ring focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50", showing && "border-ring bg-accent/60")}>
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-primary"><PanelRight className="size-4" /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{canvasTitle(view)}</span>
        <span className="block text-[13px] text-muted-foreground">{canvasNote(view)}</span>
      </span>
      <span className="text-[13px] font-medium text-primary">{showing ? "Showing" : "Open"}</span>
    </button>
  );
}
