"use client";
/* The skills on Learn. A row someone acts on stays where it is and says what happened, with Undo, until they come back to the page. */
import { Check, ChevronDown, ExternalLink } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { cn } from "cn";
import { ErrorNote, api } from "@/components/client";
import { Empty } from "@/components/common";
import { Button, buttonVariants } from "@/components/ui/button";
import type { LearnView, SkillView } from "@/lib/learn/find";
import type { SkillState } from "@/lib/learn/state";
import { LIST, Section } from "./parts";

const TAP = "h-11 md:h-9";
/** On a phone the buttons sit under the text, so the words of a tertiary button line up with it. */
const QUIET = `${TAP} -ml-3 px-3 md:ml-0`;
const ADD_LINE = "/profile#add-line";

export function LearnSkills(latest: LearnView) {
  const router = useRouter();
  // What was here when they arrived. Saving refreshes the page behind the scenes, so the Back button never shows an old list.
  const [{ matches, learning, more, known }, setView] = useState(latest);
  const [done, setDone] = useState<Record<string, { from: SkillState; to: SkillState }>>({});
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<{ id: string; text: string } | null>(null);
  const asks = (n: number) => `${n} of your ${matches.count} ${matches.kind} ${matches.count === 1 ? "match" : "matches"} ${n === 1 ? "asks" : "ask"} for this`;

  async function save(skill: string, state: SkillState, first?: boolean) {
    setBusy(true);
    setErr(null);
    try { await api("/api/learn", "POST", { skill, state, first }); router.refresh(); return true; }
    catch (e) { setErr({ id: skill, text: (e as Error).message }); return false; }
    finally { setBusy(false); }
  }
  const move = async (s: SkillView, from: SkillState, to: SkillState) => { if (await save(s.id, to)) setDone((d) => ({ ...d, [s.id]: { from, to } })); };
  /** The card's skill goes back to the front of the list, where it was. */
  const undo = async (s: SkillView) => {
    if (await save(s.id, done[s.id].from, s.id === learning[0]?.id)) setDone((d) => Object.fromEntries(Object.entries(d).filter(([id]) => id !== s.id)));
  };
  const promote = async (s: SkillView) => { if (await save(s.id, "learning", true)) setView((v) => ({ ...v, learning: [s, ...v.learning.filter((x) => x.id !== s.id)] })); };

  const result = (s: SkillView) => {
    const { to } = done[s.id];
    return (
      <Done text={to === "known" ? `You know ${s.name}. It’s not on your resume yet.` : to === "learning" ? `${s.name} is on your learning list.` : `${s.name} is off your list.`}>
        <Button variant="tertiary" className={QUIET} disabled={busy} aria-label={`Undo: ${s.name}`} onClick={() => void undo(s)}>Undo</Button>
        {to === "known" && <Link href={ADD_LINE} className={buttonVariants({ variant: "secondary", className: TAP })}>Add a line<span className="sr-only"> about {s.name}</span></Link>}
      </Done>
    );
  };
  const problem = (s: SkillView) => err?.id === s.id && <div className="mt-3"><ErrorNote text={err.text} /></div>;
  const row = (s: SkillView, note: React.ReactNode, buttons: React.ReactNode) => (
    <li key={s.id} className="py-4" data-testid={`skill-${s.id}`}>
      {done[s.id] ? result(s) : (
        <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between md:gap-4">
          <div className="min-w-0 flex-1"><h3 className="text-[15px]/6 font-medium">{s.name}</h3>{note}</div>
          <div className="flex flex-wrap gap-2 md:shrink-0">{buttons}</div>
        </div>
      )}
      {problem(s)}
    </li>
  );
  const lesson = (s: SkillView) => <p className="text-sm text-muted-foreground">Free lesson: {s.lesson.title}, from {s.lesson.source}</p>;
  const jobs = (s: SkillView) => (s.jobs.length ? <Asking skill={s} label={asks(s.jobs.length)} /> : <p className="text-sm text-muted-foreground">None of your {matches.kind} matches ask for this right now.</p>);

  const [card, ...later] = learning;
  if (!card && !more.length && !known.length) {
    return <Empty><p>{matches.count ? "Nothing new here. Your resume already mentions the skills we have lessons for that your matches ask for." : "No good matches yet. When there are some, the skills they ask for show up here."}</p></Empty>;
  }
  return (
    <>
      {card && (
        <section aria-label="You’re learning" className="rounded-2xl border p-5 sm:p-6" data-testid="learning-card">
          {done[card.id] ? result(card) : (
            <>
              <p className="text-[13px]/5 text-muted-foreground">You’re learning</p>
              <h2 className="mt-1">{card.name}</h2>
              <p className="mt-0.5 mb-4 text-sm text-muted-foreground">
                {card.jobs.length ? <>{card.jobs.length} of your <Link href={matches.href} className="font-medium text-primary hover:underline">{matches.count} {matches.kind} {matches.count === 1 ? "match" : "matches"}</Link> {card.jobs.length === 1 ? "asks" : "ask"} for this, including {[...new Set(card.jobs.map((j) => j.company))].slice(0, 2).join(" and ")}.</> : `None of your ${matches.kind} matches ask for this right now.`}
              </p>
              <ol>
                <Step n={1} title="Take a free lesson" note={`${card.lesson.title}, from ${card.lesson.source}`}>
                  <a href={card.lesson.url} target="_blank" rel="noreferrer" className={buttonVariants({ className: TAP })}><ExternalLink /> Open lesson<span className="sr-only"> (opens in a new tab)</span></a>
                </Step>
                <Step n={2} title="Practice with Bounce" note={`3 interview questions about ${card.name}, with feedback on your answers`}>
                  <Link href={`/learn/practice/${card.id}`} className={buttonVariants({ variant: "secondary", className: TAP })}>Practice</Link>
                </Step>
                <Step n={3} title="Say when you know it" note="It never goes on your resume by itself.">
                  <Button variant="tertiary" className={QUIET} disabled={busy} aria-label={`Remove ${card.name} from your list`} onClick={() => void move(card, "learning", "new")}>Remove</Button>
                  <Button variant="secondary" className={TAP} disabled={busy} onClick={() => void move(card, "learning", "known")}>I know this</Button>
                </Step>
              </ol>
            </>
          )}
          {problem(card)}
        </section>
      )}
      {later.length > 0 && (
        <Section title="Next on your list"><ul className={LIST}>{later.map((s) => row(s, <>{lesson(s)}{jobs(s)}</>, <>
          <Button variant="tertiary" className={QUIET} disabled={busy} aria-label={`Remove ${s.name} from your list`} onClick={() => void move(s, "learning", "new")}>Remove</Button>
          <Button variant="secondary" className={TAP} disabled={busy} aria-label={`Learn ${s.name} now`} onClick={() => void promote(s)}>Learn this now</Button>
        </>))}</ul></Section>
      )}
      {more.length > 0 && (
        <Section title={card ? "More skills to look at" : "Skills to look at"}><ul className={LIST}>{more.map((s) => row(s, <>{lesson(s)}{jobs(s)}</>, <>
          <Button variant="tertiary" className={QUIET} disabled={busy} aria-label={`I know this: ${s.name}`} onClick={() => void move(s, "new", "known")}>I know this</Button>
          <Button variant="secondary" className={TAP} disabled={busy} aria-label={`I want to learn it: ${s.name}`} onClick={() => void move(s, "new", "learning")}>I want to learn it</Button>
        </>))}</ul></Section>
      )}
      {known.length > 0 && (
        <Section title="Skills you know" note="Write a line about where you used it, and tailored resumes can include it."><ul className={LIST}>{known.map((s) => row(s, <p className="text-sm text-muted-foreground">{s.jobs.length ? `${asks(s.jobs.length)}. ` : ""}It’s not on your resume.</p>, <>
          <Button variant="tertiary" className={QUIET} disabled={busy} aria-label={`Remove ${s.name} from your list`} onClick={() => void move(s, "known", "new")}>Remove</Button>
          <Link href={ADD_LINE} className={buttonVariants({ variant: "secondary", className: TAP })}>Add a line<span className="sr-only"> about {s.name}</span></Link>
        </>))}</ul></Section>
      )}
    </>
  );
}

/** Takes the place of the buttons that were pressed, so the keyboard stays here. */
function Done({ text, children }: { text: string; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.focus(); }, []);
  return (
    <div ref={box} tabIndex={-1} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 outline-none">
      <p role="status" className="flex min-w-0 items-start gap-2 text-sm"><Check className="mt-0.5 size-4 shrink-0 text-success" aria-hidden />{text}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

function Step({ n, title, note, children }: { n: number; title: string; note: string; children: React.ReactNode }) {
  return (
    <li className="flex flex-col gap-3 border-t py-4 last:pb-0 md:flex-row md:items-center md:justify-between md:gap-4">
      <div className="flex min-w-0 gap-3">
        <span aria-hidden className="grid size-6 shrink-0 place-items-center rounded-full bg-secondary text-[13px]/5 font-semibold">{n}</span>
        <div className="min-w-0"><h3 className="text-[15px]/6 font-medium">{title}</h3><p className="text-sm text-muted-foreground">{note}</p></div>
      </div>
      <div className="flex flex-wrap gap-2 pl-9 md:shrink-0 md:pl-0">{children}</div>
    </li>
  );
}

/** How many matches ask for it, and which ones. */
function Asking({ skill, label }: { skill: SkillView; label: string }) {
  const [open, setOpen] = useState(false);
  const list = `jobs-${skill.id}`;
  return (
    <>
      <button type="button" aria-expanded={open} aria-controls={list} onClick={() => setOpen(!open)} className="flex min-h-11 items-center gap-1 rounded-lg text-left text-sm font-medium text-primary hover:underline md:min-h-6">
        {label}<ChevronDown className={cn("size-4 shrink-0 transition-transform", open && "rotate-180")} aria-hidden />
      </button>
      <ul id={list} hidden={!open} aria-label={`Jobs that ask for ${skill.name}`} className="mt-2 rounded-xl bg-muted px-4 py-2 text-sm">
        {skill.jobs.map((j) => <li key={j.id}><Link href={`/jobs/${j.id}`} className="block py-3 hover:underline md:py-1">{j.title} <span className="text-muted-foreground">· {j.company}</span></Link></li>)}
      </ul>
    </>
  );
}
