"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Lightbulb, Mic, MicOff, PhoneOff, RotateCcw, SkipForward, Video, VideoOff } from "lucide-react";
import { BounceCharacter, type Mood } from "@/components/bounce/character";
import { heard } from "@/components/bounce/face";
import { ErrorNote, api } from "@/components/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { AnswerReview, FollowUp, Review, Written } from "@/lib/practice/interview";
import { PEOPLE, WATCH_FOR, delivery, isStory, workOn, type Heard } from "@/lib/practice/score";
import { CLOSING_QUESTION, closing, closingNoQuestions, greeting, mockSteps, needsCare, plainFollowUp, thanks, withWritten, type Turn } from "@/lib/practice/mock";
import { STAR, directQuestions, otherQuestions, quickCheck, type PracticeQuestion } from "@/lib/practice/star";
import { Control, Line, Name, Preview, useFullScreen } from "./call";
import { Ears } from "./ears";
import type { useCamera } from "./use-camera";
import { hush, speak } from "./voice";

/** How long Bounce waits in silence before moving on. People pause to think, so it warns first and any word stops it. */
const QUIET_MS = 3500, WARN_MS = 3000, SHORT_ANSWER_EXTRA_MS = 4000, CANT_HEAR_MS = 14_000;
const count = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
class Stopped extends Error {}

/** Which questions this browser has asked lately, so the next interview is different. Never the answers. */
const ASKED = "practice-asked";
function askedLately(): string[] { try { return JSON.parse(localStorage.getItem(ASKED) ?? "[]") as string[]; } catch { return []; } }
function remember(q: string) { try { localStorage.setItem(ASKED, JSON.stringify([q, ...askedLately().filter((x) => x !== q)].slice(0, 16))); } catch { /* private window: questions may repeat */ } }

interface Props { jobId: string; title: string; company: string; mix: PracticeQuestion[]; pool: PracticeQuestion[]; ai: boolean; cam: ReturnType<typeof useCamera>; onCamera: boolean; hears: boolean; aloud: boolean; keep: boolean; onLeave: () => void }

/** A practice interview that runs like a conversation: Bounce talks, listens, asks more, and saves its pointers for the end. */
export function MockInterview({ jobId, title, company, mix, pool, ai, cam, onCamera, hears, aloud, keep, onLeave }: Props) {
  const [mood, setMood] = useState<Mood>("idle");
  const [line, setLine] = useState("");
  const [step, setStep] = useState(0);
  const [listening, setListening] = useState<"no" | "ready" | "answer">("no");
  const [typing, setTyping] = useState(!hears);
  const [draft, setDraft] = useState("");
  const [notice, setNotice] = useState<"" | "done?" | "cant-hear">("");
  const [left, setLeft] = useState(0); // seconds until Bounce moves on
  const [tips, setTips] = useState(false);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [over, setOver] = useState<"" | "review" | "care">("");
  const ours = useMemo(() => mockSteps(mix, { pool, other: otherQuestions(title), direct: directQuestions(), recent: askedLately() }), [mix, pool, title]);
  const steps = { length: ours.length }; // Bounce's own questions keep the same count
  useFullScreen(!over);

  // What the running conversation needs to read right now, without waiting for a redraw.
  const live = useRef({ typing: !hears, muted: false, said: "", heardAt: 0, firstAt: 0, since: 0, done: null as (() => void) | null, replaying: false });
  useEffect(() => { live.current.muted = cam.muted; }, [cam.muted]);
  const ears = useRef<Ears | null>(null);
  const run = useRef<{ on: boolean; turns: Turn[] }>({ on: false, turns: [] });
  const camera = useRef(cam);
  useEffect(() => { camera.current = cam; });

  useEffect(() => {
    const me = { on: true, turns: [] as Turn[] };
    run.current = me;
    const go = async <T,>(p: Promise<T>): Promise<T> => { const v = await p; if (!me.on) throw new Stopped(); return v; };
    ears.current = new Ears({
      words: (t) => { live.current.said = `${live.current.said} ${t}`.trim(); },
      sound: () => { heard.tell(); live.current.heardAt = Date.now(); live.current.firstAt ||= Date.now(); setNotice(""); },
      broken: () => { live.current.typing = true; setTyping(true); setDraft(live.current.said); },
    });

    const say = async (text: string) => {
      setLine(text);
      setMood("talking");
      await go(speak(text, aloud));
      setMood("idle");
    };
    /** Opens the ears (or the text box) until they're done, and returns what they said. */
    let took = 0;
    const hear = async (what: "ready" | "answer"): Promise<string> => {
      const l = live.current;
      Object.assign(l, { said: "", heardAt: 0, firstAt: 0, since: Date.now() });
      setDraft("");
      setNotice("");
      setMood("listening");
      setListening(what);
      if (!l.typing && !l.muted) ears.current?.start();
      await go(new Promise<void>((done) => { l.done = done; }));
      l.done = null;
      took = !l.typing && l.firstAt ? Math.round((l.heardAt - l.firstAt) / 1000) : 0;
      setListening("no");
      setNotice("");
      setMood("thinking");
      await go(ears.current!.stop());
      return l.said.trim();
    };
    const askMore = async (question: string, answer: string): Promise<FollowUp> => {
      if (ai) {
        // Too slow or not working: use the free follow-up, so the conversation never stalls.
        const r = await go(Promise.race([api<FollowUp>("/api/practice/turn", "POST", { jobId, question, answer }).catch(() => null), wait(10_000).then(() => null)]));
        if (r) return r;
      }
      return { followUp: plainFollowUp(answer, question), care: false };
    };
    const care = () => { me.on = false; hush(); ears.current?.abort(); camera.current.turnOff(); setOver("care"); };

    // Written while Bounce says hello, so nobody waits. Slow or not working: use ours.
    const writing = ai ? Promise.race([api<Written>("/api/practice/questions", "POST", { jobId, recent: askedLately() }).catch(() => null), wait(14_000).then(() => null)]) : Promise.resolve(null);
    (async () => {
      await go(wait(700));
      if (keep && onCamera) camera.current.record({ long: true });
      await say(greeting(title, company));
      if (needsCare(await hear("ready"))) return care();
      const asked = withWritten(ours, (await go(writing))?.questions ?? []);
      for (const [i, s] of asked.entries()) {
        setStep(i + 1);
        remember(s.text);
        await say(s.say ?? s.text);
        const answer = await hear("answer");
        if (!answer) continue; // skipped
        if (needsCare(answer)) return care();
        const turn: Turn = { question: s.text, shows: s.shows, answer, seconds: took };
        me.turns.push(turn);
        setTurns([...me.turns]);
        const [more] = await Promise.all([s.story ? askMore(s.text, answer) : { followUp: null, care: false }, go(wait(500)).then(() => say(thanks(i))).then(() => setMood("thinking"))]);
        if (more.care) return care();
        if (more.followUp) {
          turn.followUp = more.followUp;
          await say(more.followUp);
          turn.followUpAnswer = await hear("answer");
          if (needsCare(turn.followUpAnswer)) return care();
          setTurns([...me.turns]);
          await go(wait(500));
          await say(thanks(i + 1));
        }
      }
      setStep(steps.length + 1);
      await say(CLOSING_QUESTION);
      const theirs = await hear("answer");
      if (needsCare(theirs)) return care();
      await say(count(theirs) >= 4 ? closing(company) : closingNoQuestions);
      finish();
    })().catch((e) => { if (!(e instanceof Stopped)) throw e; });

    return () => { me.on = false; hush(); ears.current?.abort(); };
    // One conversation per visit: everything it needs is set before it starts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Watches the silence while they talk.
  useEffect(() => {
    if (listening === "no" || typing) return;
    const t = setInterval(() => {
      const l = live.current;
      if (l.muted || l.replaying) { l.since = Date.now(); if (l.heardAt) l.heardAt = Date.now(); setNotice(""); return; }
      if (!l.heardAt) { if (Date.now() - l.since > CANT_HEAR_MS) setNotice("cant-hear"); return; }
      const quiet = Date.now() - l.heardAt;
      if (listening === "ready") { if (quiet > 1200) l.done?.(); return; }
      const patience = QUIET_MS + (count(l.said) < 25 ? SHORT_ANSWER_EXTRA_MS : 0);
      if (quiet > patience + WARN_MS) l.done?.(); else if (quiet > patience) { setNotice("done?"); setLeft(Math.ceil((patience + WARN_MS - quiet) / 1000)); }
    }, 200);
    return () => clearInterval(t);
  }, [listening, typing]);

  function finish() {
    run.current.on = false;
    hush();
    ears.current?.abort();
    cam.stop();
    cam.turnOff();
    setTurns([...run.current.turns]);
    setOver("review");
  }
  function done() {
    if (live.current.typing) live.current.said = draft.trim() || (listening === "ready" ? "Ready" : "");
    live.current.done?.();
  }
  function skip() {
    ears.current?.abort();
    live.current.said = "";
    live.current.done?.();
  }
  function mic() {
    if (cam.muted) { live.current.muted = false; if (listening !== "no" && !typing) ears.current?.start(); } else { live.current.muted = true; void ears.current?.stop(); }
    cam.toggleMic();
  }
  async function again() {
    const l = live.current;
    l.replaying = true;
    await ears.current?.stop();
    setMood("talking");
    await speak(line, aloud);
    l.replaying = false;
    if (!run.current.on || !l.done) return;
    setMood("listening");
    if (!l.typing && !l.muted) ears.current?.start();
  }
  function typeInstead() {
    ears.current?.abort();
    live.current.typing = true;
    setTyping(true);
    setDraft(live.current.said);
    setNotice("");
  }

  if (over === "care") {
    return (
      <Card className="max-w-2xl gap-4 p-6" role="alert">
        <h2>Let&apos;s stop here. You matter more than this.</h2>
        <p className="text-[15px]/6">It sounds like things may be very heavy right now. In the US you can call or text <a className="font-semibold text-primary underline" href="tel:988">988</a> any time, for free, and talk with someone. If you&apos;re in danger, call 911.</p>
        <div><Button variant="secondary" onClick={onLeave}>Close practice</Button> {turns.length > 0 && <Button variant="tertiary" onClick={() => setOver("review")}>I&apos;m okay, show my answers</Button>}</div>
      </Card>
    );
  }
  if (over === "review") return <AfterInterview jobId={jobId} company={company} ai={ai} turns={turns} cam={cam} spoken={hears} onCare={() => setOver("care")} onLeave={onLeave} />;

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-background" data-testid="mock-call">
      <div className="mx-auto flex min-h-full max-w-[1500px] flex-col gap-3 px-4 pt-3 lg:gap-4 lg:px-6 lg:pt-4">
        <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground"><span className="font-medium text-foreground">Mock interview, {company}</span><span>{step === 0 ? "Getting started" : step > steps.length ? "Last question" : `Question ${step} of ${steps.length + 1}`}</span></div>
        <div className={onCamera ? "mx-auto grid w-full gap-4 lg:max-w-[calc((100dvh-22rem)*3.6)] lg:grid-cols-2" : "mx-auto w-full max-w-2xl"}>
          <div className="relative aspect-[5/2] overflow-hidden rounded-2xl bg-accent lg:aspect-video">
            <BounceCharacter mood={mood} hears={hears && !typing} className="absolute inset-0 m-auto h-[84%]" />
            <Name>Bounce</Name>
          </div>
          {onCamera && (
            <div className="relative aspect-video overflow-hidden rounded-2xl bg-foreground">
              <Preview stream={cam.stream} />
              {cam.hidden && <p className="absolute inset-0 grid place-items-center text-background">Your camera is off</p>}
              {cam.recording && <span className="absolute top-3 left-3 inline-flex items-center gap-2 rounded-full bg-foreground/70 px-3 py-1 text-sm font-medium text-background"><span className="size-2.5 rounded-full bg-destructive" /> Recording</span>}
              <Name>{cam.muted ? <><MicOff className="size-3.5 text-danger" aria-hidden /> You&apos;re muted</> : "You"}</Name>
            </div>
          )}
        </div>
        <div className="mx-auto w-full max-w-3xl space-y-2 text-center">
          <p aria-live="polite" className="min-h-14 text-lg leading-7 lg:leading-8 font-semibold lg:text-2xl" data-testid="mock-line">{line}</p>
          <p className="min-h-6 text-sm text-muted-foreground" role="status" data-testid="mock-status">
            {hears && typing && listening !== "no" ? "I'm having trouble hearing you, so please type." : notice === "done?" ? <>Sounds like you&apos;re done. Moving on<span aria-hidden> in {left}</span>. Keep talking if you&apos;re not.</> : notice === "cant-hear" ? "I can't hear you yet." : listening !== "no" && !typing ? (cam.muted ? "Unmute when you want to talk." : listening === "ready" ? "Listening. Just say yes." : "Listening. Take your time. When you stop talking, I'll move on.") : mood === "thinking" ? "Thinking…" : ""}
            {notice === "cant-hear" && <> <button type="button" className="text-primary underline" onClick={typeInstead}>Type instead</button></>}
          </p>
        </div>
        {typing && listening === "answer" && (
          <form className="mx-auto w-full max-w-3xl space-y-1.5" onSubmit={(e) => { e.preventDefault(); done(); }}>
            <Label htmlFor="mock-answer">Your answer</Label>
            <Textarea id="mock-answer" autoFocus className="min-h-28 text-base" maxLength={6000} value={draft} onChange={(e) => setDraft(e.target.value)} />
          </form>
        )}
        {tips && <p className="text-center text-sm text-muted-foreground">Tell it your way. If you get stuck, these four can help. People call them STAR.</p>}
        {tips && (
          <dl className="mx-auto grid w-full max-w-5xl grid-cols-2 gap-x-4 gap-y-2 rounded-xl bg-accent/50 p-4 text-sm lg:grid-cols-4" aria-label="Story tips">
            {STAR.map((s) => <div key={s.key}><dt className="font-semibold">{s.label}</dt><dd className="text-muted-foreground">{s.hint}</dd></div>)}
          </dl>
        )}
        <div className="sticky bottom-0 z-10 -mx-4 mt-auto border-t bg-background/95 px-4 py-3 backdrop-blur lg:-mx-6">
          <div className="flex flex-wrap items-stretch justify-center gap-y-2 lg:items-center lg:gap-3" role="group" aria-label="Call controls">
            {onCamera && <Control icon={cam.muted ? MicOff : Mic} label={cam.muted ? "Unmute" : "Mute"} onClick={mic} />}
            {onCamera && <Control icon={cam.hidden ? VideoOff : Video} label={cam.hidden ? "Start camera" : "Stop camera"} onClick={cam.toggleCamera} />}
            <Control icon={RotateCcw} label="Say it again" disabled={listening === "no" || mood === "talking"} onClick={() => void again()} />
            <Button size="lg" className="order-first w-full lg:order-none lg:w-auto" disabled={listening === "no" || (typing && listening === "answer" && !draft.trim())} onClick={done}><Check /> {listening === "ready" || step === 0 ? "I'm ready" : step > steps.length ? "Finish" : "Next question"}</Button>
            <Control icon={Lightbulb} label={tips ? "Hide tips" : "Story tips"} onClick={() => setTips(!tips)} />
            <Control icon={SkipForward} label="Skip" disabled={listening !== "answer"} onClick={skip} />
            <Control icon={PhoneOff} label="End interview" danger onClick={finish} />
          </div>
        </div>
      </div>
    </div>
  );
}

const HEARD: Record<Heard, { label: string; look: string }> = {
  clear: { label: "Clear", look: "bg-success-soft text-success" },
  partly: { label: "Partly", look: "bg-warning-soft text-warning" },
  missing: { label: "Missing", look: "bg-muted text-foreground" },
};
const Chip = ({ heard, none }: { heard: Heard; none?: string }) => <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${HEARD[heard].look}`}>{heard === "missing" && none ? none : HEARD[heard].label}</span>;

function Scored({ a }: { a: AnswerReview }) {
  return (
    <div className="space-y-3 rounded-xl bg-accent/50 px-4 py-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <p className="text-base font-bold">{a.score} out of 10</p>
        <ul className="flex flex-wrap gap-x-4 gap-y-1.5">{a.parts.map((p) => <li key={p.part} className="flex items-center gap-1.5">{p.part} <Chip heard={p.heard} /></li>)}</ul>
      </div>
      {a.shows && <p className="text-muted-foreground"><b className="text-foreground">What they were listening for:</b> {a.shows}</p>}
      <p>{a.note}</p>
      {a.score < 10 && a.better.length > 0 && (
        <details>
          <summary className="cursor-pointer font-semibold text-primary">A stronger way to say it</summary>
          <p className="mt-2 text-muted-foreground">Made from what you said. Fill in the [blanks] with what really happened.</p>
          <dl className="mt-2 space-y-2">{a.better.map((b) => <div key={b.part}><dt className="font-semibold">{b.part}</dt><dd>{b.line}</dd></div>)}</dl>
        </details>
      )}
    </div>
  );
}

function AfterInterview({ jobId, company, ai, turns, cam, spoken, onCare, onLeave }: Pick<Props, "jobId" | "company" | "ai" | "cam" | "onLeave"> & { turns: Turn[]; spoken: boolean; onCare: () => void }) {
  const [review, setReview] = useState<Review | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [asking, setAsking] = useState(false);
  const title = useRef<HTMLHeadingElement>(null);
  const asked = useRef(false);
  const how = delivery(turns);
  const scored = review?.answers.some(Boolean);
  const fixes = workOn(turns.flatMap((t, i) => (isStory(t.question) && review?.answers[i] ? [review.answers[i].parts] : [])));
  async function pointers() {
    setAsking(true);
    setErr(null);
    try {
      const r = await api<Review>("/api/practice/review", "POST", { jobId, turns: turns.map(({ question, shows, answer, followUp, followUpAnswer }) => ({ question, shows, answer, followUp, followUpAnswer })) });
      if (r.care) return onCare();
      setReview(r);
    } catch (e) { setErr((e as Error).message); } finally { setAsking(false); }
  }
  useEffect(() => {
    title.current?.focus();
    if (ai && turns.length && !asked.current) { asked.current = true; void pointers(); } // once, even if React runs this twice
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="max-w-3xl space-y-4" data-testid="mock-review">
      <Card className="gap-4 p-6">
        <div className="flex items-start gap-4">
          <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-accent"><BounceCharacter mood={asking ? "thinking" : turns.length ? "happy" : "idle"} className="h-14" /></span>
          <div>
            <h2 ref={title} tabIndex={-1} className="outline-none">{turns.length ? "You did it. That takes nerve." : "No answers this time, and that's okay."}</h2>
            <p className="text-sm text-muted-foreground">{turns.length ? `You answered ${turns.length} question${turns.length === 1 ? "" : "s"} for ${company}. ` : ""}Your answers aren&apos;t saved. They&apos;re gone when you leave this page.</p>
          </div>
        </div>
        {asking && <p className="text-sm text-muted-foreground" role="status">Bounce is thinking about your answers…</p>}
        <ErrorNote text={err} />
        {err && <div><Button size="sm" variant="secondary" onClick={() => void pointers()}>Try again</Button></div>}
        {review && (
          <div className="grid gap-4 sm:grid-cols-2">
            {scored && <div className="flex items-center gap-4 sm:col-span-2" data-testid="mock-score">
              <p className="shrink-0 text-4xl font-bold whitespace-nowrap text-primary">{review.score}<span className="text-lg font-medium text-muted-foreground"> out of 10</span></p>
              <p className="text-sm text-muted-foreground">How complete your answers were, on average. It isn&apos;t a guess at whether you&apos;d get the job.</p>
            </div>}
            <div><h3 className="text-[15px]/6 font-semibold">What worked</h3><p className="mt-1 text-sm">{review.worked}</p></div>
            <div><h3 className="text-[15px]/6 font-semibold">One thing to try</h3><p className="mt-1 text-sm">{review.fix}</p></div>
            <p className="rounded-xl bg-accent px-4 py-3 text-sm text-accent-foreground sm:col-span-2"><b>Next time:</b> {review.practiceNext}</p>
          </div>
        )}
        {!ai && turns.length > 0 && <p className="text-sm text-muted-foreground">AI is off in this copy, so there&apos;s no score. This is the free check, and it only counts words.</p>}
        <div className="flex flex-wrap gap-2"><Button onClick={onLeave}>Practice again</Button></div>
      </Card>
      {fixes.length > 0 && (
        <Card className="gap-3 p-6" data-testid="work-on">
          <div><h3 className="text-[15px]/6 font-semibold">What to work on</h3><p className="text-sm text-muted-foreground">Across all your stories, with the one that needs it most first.</p></div>
          <ol className="space-y-3 text-sm">{fixes.map((f) => <li key={f.part}><p className="font-semibold">{f.part} <span className="font-normal text-muted-foreground">· clear in {f.got} of {f.of}</span></p><p>{f.tip}</p></li>)}</ol>
        </Card>
      )}
      {review && (
        <Card className="gap-4 p-6">
          <div><h3 className="text-[15px]/6 font-semibold">People skills</h3><p className="text-sm text-muted-foreground">What your words showed about working with others.</p></div>
          <ul className="space-y-3 text-sm">
            {PEOPLE.map((p) => <li key={p.key}><p className="flex flex-wrap items-center gap-2 font-semibold">{p.label} <Chip heard={review.people[p.key].heard} none="Didn't come up" /></p><p className="mt-0.5 text-muted-foreground">{review.people[p.key].note}</p></li>)}
          </ul>
          <p className="border-t pt-4 text-sm"><b>How your words come across:</b> {review.tone}</p>
        </Card>
      )}
      {how.length > 0 && (
        <Card className="gap-3 p-6">
          <div><h3 className="text-[15px]/6 font-semibold">How you said it</h3><p className="text-sm text-muted-foreground">Counted on your device{spoken ? ". Browsers often leave out \"um\", so listen for those yourself" : ""}.</p></div>
          <ul className="space-y-1.5 text-sm">{how.map((c) => <Line key={c.text} ok={c.ok}>{c.text}</Line>)}</ul>
        </Card>
      )}
      {cam.take && (
        <Card className="gap-3 p-6">
          <h3 className="text-[15px]/6 font-semibold">Your recording</h3>
          <video src={cam.take.url} controls playsInline className="aspect-video w-full rounded-xl bg-foreground object-contain" aria-label="Your recording" data-testid="mock-take" />
          <div className="flex flex-wrap items-center gap-2">
            <div className="w-full text-sm"><p className="font-semibold">Watch one answer and ask yourself</p><ul className="mt-1 list-disc space-y-1 pl-5 text-muted-foreground">{WATCH_FOR.map((w) => <li key={w}>{w}</li>)}</ul><p className="mt-2 text-muted-foreground">Bounce never sees your video or scores your face or voice.</p></div>
            <Button size="sm" variant="secondary" asChild><a href={cam.take.url} download={`mock-interview.${cam.take.type.includes("mp4") ? "mp4" : "webm"}`}>Save a copy</a></Button>
            <Button size="sm" variant="tertiary" onClick={cam.deleteTake}>Delete video</Button>
          </div>
        </Card>
      )}
      {turns.length > 0 && (
        <Card className="gap-5 p-6">
          <div><h3 className="text-[15px]/6 font-semibold">What you said</h3>{spoken && <p className="text-sm text-muted-foreground">Your browser may have misheard some words.</p>}</div>
          <ol className="space-y-5">
            {turns.map((t, i) => (
              <li key={t.question} className="space-y-2 border-t pt-4 text-sm first:border-0 first:pt-0">
                <p className="text-[15px]/6 font-semibold">{t.question}</p>
                <p className="leading-6 text-muted-foreground">{t.answer}</p>
                {t.followUp && <><p className="font-semibold">{t.followUp}</p><p className="leading-6 text-muted-foreground">{t.followUpAnswer || "Skipped"}</p></>}
                {review?.answers[i] ? <Scored a={review.answers[i]} />
                  : !asking && isStory(t.question) && <ul className="space-y-1.5">{quickCheck(`${t.answer} ${t.followUpAnswer ?? ""}`).map((c) => <Line key={c.text} ok={c.ok}>{c.text}</Line>)}</ul>}
              </li>
            ))}
          </ol>
        </Card>
      )}
    </div>
  );
}
