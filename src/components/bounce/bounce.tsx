"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowUp, PanelRight, X } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { api } from "@/components/client";
import { ACTION_LABELS, STARTERS, canvasNote, canvasTitle, describeCanvas, type Action, type CanvasView, type Change, type Done, type Reply, type Suggestion } from "@/lib/bounce/types";
import { celebrate, celebrationFor } from "@/lib/celebrate";
import { Canvas } from "./canvas";
import { Spring } from "./spring";
import { SuggestionCard, type Answer } from "./suggestion";

interface Message { id: number; from: "you" | "bounce"; text: string; canvas?: CanvasView; next?: Action[]; suggestions?: Suggestion[]; /** The question to send again. */ retry?: string }

const HIDDEN_ON = ["/welcome", "/login", "/signup", "/forgot-password", "/reset-password"];

/** The helper: a button on every page, a chat, and a canvas beside it for what it looked up.
    The suggested buttons are free look-ups; typed questions use AI. Chats aren't saved.
    Bounce can offer to change something, and only a button press here makes it happen. */
export function Bounce() {
  const path = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [canvas, setCanvas] = useState<CanvasView | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [back, setBack] = useState<CanvasView | null>(null); // the list a job was opened from
  const [thinking, setThinking] = useState(false);
  const [text, setText] = useState("");
  const [answers, setAnswers] = useState<Record<string, Answer>>({}); // what was said to each card, by message and position
  const input = useRef<HTMLTextAreaElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const nextId = useRef(0);

  // Going to another page puts the canvas away, so the page can be seen. The chat stays open, except on a phone, where it covers the page.
  const [lastPath, setLastPath] = useState(path);
  if (path !== lastPath) { setLastPath(path); setCanvas(null); setBack(null); if (!window.matchMedia("(min-width: 768px)").matches) setOpen(false); }

  useEffect(() => { if (open) input.current?.focus(); }, [open]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [messages, thinking, canvas]);

  // While the canvas is up it covers the page, so keep the keyboard out of what's behind it.
  const covering = open && canvas !== null;
  useEffect(() => {
    const main = document.querySelector("main");
    main?.toggleAttribute("inert", covering);
    return () => main?.removeAttribute("inert");
  }, [covering]);

  // The practice page has its own Bounce, and the button would cover the camera controls.
  if (path.endsWith("/practice") || path.startsWith("/learn/practice/") || HIDDEN_ON.some((p) => path === p || path.startsWith(`${p}/`))) return null;

  function close() {
    setOpen(false);
    setCanvas(null);
    requestAnimationFrame(() => button.current?.focus());
  }
  function closeCanvas() {
    setCanvas(null);
    requestAnimationFrame(() => input.current?.focus());
  }
  function say(m: Omit<Message, "id">) {
    const id = nextId.current++;
    setMessages((all) => [...all, { id, ...m }]);
    return id;
  }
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
    void send(q, { question: q, history, showing: seen && describeCanvas(seen), cards: cardsSoFar() }, q);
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
  /** Looks up what's in the canvas again after something changed. */
  async function reloadCanvas() {
    const view = canvas;
    if (!view || (view.kind === "matches" && view.title !== "Best matches")) return;
    const r = await api<Reply>("/api/bounce", "POST", { action: view.kind, id: view.kind === "job" ? view.job.id : undefined }).catch(() => null);
    if (r) setCanvas((now) => (now === view ? r.canvas ?? null : now));
  }

  /** What was said to each card, so the AI knows what really happened. */
  function cardsSoFar(): string | undefined {
    const lines = messages.flatMap((m) => (m.suggestions ?? []).map((s, i) => {
      const a = answers[`${m.id}-${i}`];
      return `${s.title}: ${!a || a.state === "failed" ? "not answered yet" : { saving: "in progress", no: "they said no", done: "done", undone: "done, then undone" }[a.state]}`;
    }));
    return lines.length ? lines.slice(-10).join("\n").slice(-1500) : undefined;
  }
  const answer = (key: string, a: Answer) => setAnswers((all) => ({ ...all, [key]: a }));
  async function accept(key: string, s: Suggestion) {
    const c = s.change;
    if (s.href) {
      answer(key, { state: "done", done: { text: "Opened your job list.", link: { href: s.href, label: "Open it again" } } });
      router.push(s.href);
      return;
    }
    answer(key, { state: "saving" });
    try {
      let done: Done;
      if (c.do === "prep") {
        await api(`/api/jobs/${c.jobId}/prep`);
        done = { text: "The interview research is ready.", link: { href: `/jobs/${c.jobId}#prep`, label: "Read it" } };
      } else if (c.do === "resume") {
        const r = await api<{ versionId: string }>(`/api/jobs/${c.jobId}/tailor`);
        done = { text: "Your draft is ready to review.", link: { href: `/studio/${r.versionId}`, label: "Review it" } };
      } else {
        done = await api<Done>("/api/bounce", "POST", { accept: c });
        if (c.do === "stage" && done.from) celebrate(celebrationFor(done.from, c.stage));
      }
      answer(key, { state: "done", done });
      void reloadCanvas();
      router.refresh();
    } catch (e) {
      answer(key, { state: "failed", error: (e as Error).message });
    }
  }
  async function takeBack(key: string, done: Done) {
    if (!done.undo) return;
    answer(key, { state: "saving" });
    try {
      answer(key, { state: "undone", done: await api<Done>("/api/bounce", "POST", { takeBack: done.undo }) });
      void reloadCanvas();
      router.refresh();
    } catch (e) {
      answer(key, { state: "undone", done: { text: (e as Error).message } });
    }
  }
  /** A button in the canvas. Free ones happen right away, with an undo. Ones that use AI show the card first. */
  async function offer(change: Change) {
    try {
      const s = await api<Suggestion>("/api/bounce", "POST", { suggest: change });
      if (canvas && !window.matchMedia("(min-width: 1024px)").matches) setCanvas(null);
      const key = `${say({ from: "bounce", text: "", suggestions: [s] })}-0`;
      if (change.do === "stage") await accept(key, s);
    } catch (e) {
      say({ from: "bounce", text: (e as Error).message });
    }
  }

  if (!open) {
    return (
      <Button ref={button} variant="secondary" size="lg" onClick={() => setOpen(true)} data-testid="bounce-open" className="fixed right-4 bottom-4 z-40 size-12 gap-2 border bg-card p-0 text-[15px]/6 shadow-lg hover:bg-secondary md:right-6 md:bottom-6 md:w-auto md:pr-5 md:pl-4">
        <Spring className="size-5 text-primary" /> <span className="sr-only md:not-sr-only">Ask Bounce</span>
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
          <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-xs font-medium text-accent-foreground">Beta</span>
          <Button variant="ghost" size="icon" className="ml-auto size-11 md:size-9" aria-label="Close Bounce" onClick={close}><X /></Button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto px-4 py-5" role="log" aria-label="Messages">
          {messages.length === 0 && (
            <div className="space-y-1.5">
              <p className="text-lg font-semibold tracking-tight">Hi, I&apos;m Bounce.</p>
              <p className="text-sm text-muted-foreground">I can look through your jobs and applications, help you decide what to do next, and keep your list up to date. I always ask before I change anything, and I never apply for you.</p>
              <p className="text-sm text-muted-foreground">The buttons below are free. Questions you type use AI.</p>
            </div>
          )}
          <ul className="space-y-5">
            {messages.map((m) => (
              <li key={m.id} className={m.from === "you" ? "flex justify-end" : "space-y-3"}>
                <span className="sr-only">{m.from === "you" ? "You: " : "Bounce: "}</span>
                {m.text && <p className={cn("text-[15px]/6 leading-6 whitespace-pre-line", m.from === "you" && "max-w-[85%] rounded-2xl rounded-br-md bg-accent px-4 py-3 text-accent-foreground")}>{m.text}</p>}
                {m.canvas && <CanvasCard view={m.canvas} showing={canvas === m.canvas} onOpen={() => show(m.canvas!)} />}
                {m.suggestions?.map((s, i) => {
                  const key = `${m.id}-${i}`;
                  const a = answers[key];
                  return <SuggestionCard key={key} s={s} answer={a} onYes={() => void accept(key, s)} onNo={() => answer(key, { state: "no" })} onUndo={() => { if (a?.state === "done") void takeBack(key, a.done); }} />;
                })}
                {m.retry && <Button variant="secondary" size="sm" onClick={() => ask(m.retry!)} disabled={thinking}>Try again</Button>}
              </li>
            ))}
          </ul>
          {thinking && <p className="mt-5 flex items-center gap-2 text-sm text-muted-foreground"><Spring hop className="size-5 text-primary" /> Thinking…</p>}
          <div ref={end} />
        </div>

        <div className="shrink-0 space-y-3 border-t p-4">
          {choices.length > 0 && (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Things to ask">
              {choices.map((c) => <Button key={c} variant="secondary" size="sm" className="h-auto min-h-9 py-1.5 text-left text-[13px]/5 whitespace-normal" onClick={() => void press(c)}>{ACTION_LABELS[c]}</Button>)}
            </div>
          )}
          <form onSubmit={(e) => { e.preventDefault(); ask(text); }} className="flex items-end gap-2 rounded-2xl border border-input bg-background p-1.5 pl-4 focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring">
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
          view={canvas} busy={thinking} onClose={closeCanvas} onJob={(id) => void openJob(id)} onAsk={ask} onChanged={() => void reloadCanvas()} onOffer={(c) => void offer(c)}
          onBack={back ? () => show(back) : undefined} backLabel={back ? canvasTitle(back) : undefined}
        />
      )}
    </aside>
  );
}

function CanvasCard({ view, showing, onOpen }: { view: CanvasView; showing: boolean; onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} aria-pressed={showing} className={cn("flex w-full items-center gap-3 rounded-2xl border bg-background p-3 text-left transition-colors outline-none hover:border-ring focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring", showing && "border-ring bg-accent/60")}>
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-accent text-primary"><PanelRight className="size-4" /></span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-semibold">{canvasTitle(view)}</span>
        <span className="block text-[13px]/5 text-muted-foreground">{canvasNote(view)}</span>
      </span>
      <span className="text-[13px]/5 font-medium text-primary">{showing ? "Showing" : "Open"}</span>
    </button>
  );
}
