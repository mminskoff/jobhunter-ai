"use client";

import { useEffect, useRef, useState } from "react";
import { Circle, Download, Lightbulb, Mic, MicOff, PhoneOff, SkipForward, Square, Trash2, Video, VideoOff, Volume2 } from "lucide-react";
import { cn } from "cn";
import { BounceCharacter, type Mood } from "@/components/bounce/character";
import { ErrorNote, api } from "@/components/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { companyFor } from "@/lib/practice/companies";
import type { Feedback } from "@/lib/practice/feedback";
import { STAR, commonQuestions, quickCheck, type PracticeQuestion } from "@/lib/practice/star";
import { Control, Line, Name, Preview, useFullScreen } from "./call";
import { canTranscribe } from "./ears";
import { MockInterview } from "./mock-interview";
import { useCamera } from "./use-camera";
import { hush, speak, warmUp } from "./voice";

const FROM = { research: "Based on research about this company", job: "Based on this job", role: "Often asked for this kind of job", direct: "A common interview question", field: "Often suggested for your field", common: "A common interview question", skill: "Written for this skill" };
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Practice for one job, or for one skill from Learn (then `company` is the skill's name and there's no mock interview). */
export function Practice({ jobId = "", skillId, title: jobTitle, company, mix, pool, ai }: { jobId?: string; skillId?: string; title: string; company: string; mix: PracticeQuestion[]; pool: PracticeQuestion[]; ai: boolean }) {
  const common = commonQuestions();
  const all = [...mix, ...pool].filter((x, i, a) => a.findIndex((y) => y.text === x.text) === i);
  const [pick, setPick] = useState("mix"); // "mix", "common", or one question's place in `all`
  const questions = pick === "mix" ? mix : pick === "common" ? common : [all[Number(pick)]];
  const [stage, setStage] = useState<"setup" | "mock" | "practice" | "done">("setup");
  const [kind, setKind] = useState<"mock" | "drill">(skillId ? "drill" : "mock");
  const [hears, setHears] = useState(true); // mock interview: by voice, or typed
  const [keep, setKeep] = useState(true);
  const [how, setHow] = useState<"camera" | "typing">("camera");
  const [aloud, setAloud] = useState(true);
  const [transcribe, setTranscribe] = useState(false);
  const [canHear, setCanHear] = useState(false);
  const [starting, setStarting] = useState(false);
  const [at, setAt] = useState(0);
  const [answer, setAnswer] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const [checked, setChecked] = useState(false);
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [asking, setAsking] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [tips, setTips] = useState<boolean | null>(null); // null: shown until there's an answer to work on
  const [practiced, setPracticed] = useState<number[]>([]);
  const cam = useCamera({ transcribe: kind === "drill" && transcribe && canHear, onWords: (t) => setAnswer((a) => (a ? `${a} ${t}` : t)) });
  const saying = useRef(0);
  const title = useRef<HTMLHeadingElement>(null);
  const results = useRef<HTMLDivElement>(null);
  const q = questions[at];
  const known = skillId ? undefined : companyFor(company);

  useEffect(() => { setCanHear(canTranscribe()); return hush; }, []);
  useEffect(() => { if (stage === "practice" || stage === "done") title.current?.focus(); }, [stage, at]);
  useFullScreen(stage === "practice" && how === "camera");
  useEffect(() => { if (feedback || checked) results.current?.focus(); }, [feedback, checked]);

  function say(text: string) {
    setSpeaking(true);
    const mine = ++saying.current;
    void speak(text).then(() => { if (mine === saying.current) setSpeaking(false); });
  }
  async function start() {
    setStarting(true);
    warmUp();
    if (how === "camera" && !(await cam.turnOn())) { setStarting(false); return; }
    setStarting(false);
    if (kind === "mock") { setStage("mock"); return; }
    setStage("practice");
    if (aloud) say(questions[0].text);
  }
  function fresh() {
    cam.deleteTake();
    setAnswer("");
    setChecked(false);
    setFeedback(null);
    setErr(null);
  }
  function record() {
    hush();
    setSpeaking(false);
    fresh();
    cam.record();
  }
  function go(to: number) {
    if (cam.recording) cam.stop();
    if (answer.trim() || cam.take || cam.recording) setPracticed((p) => [...new Set([...p, at])]);
    fresh();
    if (to >= questions.length) { cam.turnOff(); setStage("done"); return; }
    setAt(to);
    if (aloud) say(questions[to].text);
  }
  function finish() { go(questions.length); }
  async function pointers() {
    setAsking(true);
    setErr(null);
    try {
      setFeedback(await api<Feedback>("/api/practice", "POST", { ...(skillId ? { skill: skillId } : { jobId }), question: q.text, answer }));
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setAsking(false);
    }
  }

  if (stage === "mock") {
    return <MockInterview jobId={jobId} title={jobTitle} company={company} mix={mix} pool={pool} ai={ai} cam={cam} onCamera={how === "camera"} hears={how === "camera" && hears && canHear} aloud={aloud} keep={keep} onLeave={() => { cam.turnOff(); cam.deleteTake(); setStage("setup"); }} />;
  }

  if (stage === "setup") {
    return (
      <form className="max-w-2xl" onSubmit={(e) => { e.preventDefault(); void start(); }}>
        <Card className="gap-6 p-6">
          {!skillId && <fieldset className="space-y-3">
            <legend className="mb-3 text-[15px]/6 font-semibold">What kind of practice?</legend>
            <Choice name="kind" checked={kind === "mock"} onChange={() => setKind("mock")} label="Mock interview" help={`Bounce talks with you like a real interviewer and asks follow-ups. Pointers come at the end. About 15 minutes.${ai ? " Bounce reads the posting and writes the questions. Uses AI, for about 3¢." : ""}`} />
            <Choice name="kind" checked={kind === "drill"} onChange={() => setKind("drill")} label="One question at a time" help="Record an answer, play it back, and try it again." />
          </fieldset>}
          {known && <p className="text-sm" data-testid="listens">Career guides say {known.name} often listens for: {known.listens.join("; ")}. <span className="text-muted-foreground">This isn&apos;t the company&apos;s own list.</span></p>}
          {kind === "drill" && !skillId && <div className="space-y-1.5">
            <Label htmlFor="pick" className="text-[15px]/6 font-semibold">What would you like to practice?</Label>
            <NativeSelect id="pick" aria-describedby="pick-help" value={pick} onChange={(e) => setPick(e.target.value)}>
              <option value="mix">A mix for this job ({mix.length} questions)</option>
              <option value="common">The most common questions ({common.length})</option>
              <optgroup label="Just one question">{all.map((x, i) => <option key={x.text} value={i}>{x.text}</option>)}</optgroup>
            </NativeSelect>
            <p id="pick-help" className="text-sm text-muted-foreground">They come from public career guides and hiring sites. Your interviewer may ask others.</p>
          </div>}
          <fieldset className="space-y-3">
            <legend className="mb-3 text-[15px]/6 font-semibold">How would you like to answer?</legend>
            {kind === "mock" ? <>
              {canHear && <Choice name="how" checked={how === "camera" && hears} onChange={() => { setHow("camera"); setHears(true); }} label="Talk, on camera" help="Closest to the real thing. Bounce has to hear you, so your browser turns your speech into text. Some browsers, like Chrome, send the sound to their own service to do it." />}
              <Choice name="how" checked={how === "camera" && !(hears && canHear)} onChange={() => { setHow("camera"); setHears(false); }} label="Type, on camera" help="See yourself, and type your answers." />
              <Choice name="how" checked={how === "typing"} onChange={() => setHow("typing")} label="Just type" help="No camera or microphone." />
            </> : <>
            <Choice name="how" checked={how === "camera"} onChange={() => setHow("camera")} label="On camera" help="See yourself, record, and play it back. The video stays in this tab. It's never uploaded, and it's gone when you leave." />
            <Choice name="how" checked={how === "typing"} onChange={() => setHow("typing")} label="By typing" help="No camera or microphone." />
            </>}
            {how === "camera" && kind === "mock" && <p className="text-sm text-muted-foreground">Your video stays in this tab. It&apos;s never uploaded, and it&apos;s gone when you leave.</p>}
          </fieldset>
          <fieldset className="space-y-3">
            <legend className="mb-3 text-[15px]/6 font-semibold">Extras</legend>
            <Choice type="checkbox" checked={aloud} onChange={() => setAloud(!aloud)} label={kind === "mock" ? "Hear Bounce talk" : "Read questions out loud"} />
            {kind === "mock" && how === "camera" && <Choice type="checkbox" checked={keep} onChange={() => setKeep(!keep)} label="Record it, so I can watch it after" />}
            {kind === "drill" && how === "camera" && (canHear
              ? <Choice type="checkbox" checked={transcribe} onChange={() => setTranscribe(!transcribe)} label="Turn my speech into text" help="Your browser does this. Some browsers, like Chrome, send the sound to their own service to do it. Leave it off and you can type your main points instead." />
              : <p className="text-sm text-muted-foreground">This browser can&apos;t turn speech into text. You can record, then type your main points.</p>)}
          </fieldset>
          <ErrorNote text={cam.problem} />
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" size="lg" disabled={starting}>{starting ? "Starting the camera…" : kind === "mock" ? "Start interview" : "Start practice"}</Button>
            <p className="text-sm text-muted-foreground">{kind === "mock" ? "" : `${questions.length} question${questions.length === 1 ? "" : "s"}. `}Stop any time.</p>
          </div>
        </Card>
      </form>
    );
  }

  if (stage === "done") {
    return (
      <Card className="max-w-2xl gap-4 p-6">
        <h2 ref={title} tabIndex={-1} className="outline-none">{practiced.length ? "Nice work. That takes nerve." : "All done for now."}</h2>
        <p className="text-sm text-muted-foreground">{practiced.length ? `You practiced ${practiced.length} answer${practiced.length === 1 ? "" : "s"} for ${company}. ` : ""}The camera is off, and your recordings and answers are gone.</p>
        <div><Button onClick={() => { setPracticed([]); setAt(0); setStage("setup"); }}>Practice again</Button></div>
      </Card>
    );
  }

  const onCamera = how === "camera";
  const mood: Mood = cam.recording ? "listening" : speaking ? "talking" : asking ? "thinking" : feedback || checked ? "happy" : "idle";
  const showAnswer = !onCamera || cam.take || answer;
  const last = at + 1 >= questions.length;
  const showTips = tips ?? !(onCamera && showAnswer);
  const starTips = (
    <dl className={cn("grid gap-x-4 gap-y-2 rounded-xl bg-accent/50 p-4 text-sm sm:grid-cols-2", onCamera && "grid-cols-2 lg:grid-cols-4")} aria-label="Story tips">
      {STAR.map((s) => <div key={s.key}><dt className="font-semibold">{s.label}</dt><dd className="text-muted-foreground">{s.hint}</dd></div>)}
    </dl>
  );
  const answerPanel = (
    <>
      {showAnswer && !cam.recording && (
        <Card className="gap-3 p-6">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="space-y-1">
              <Label htmlFor="answer" className="text-[15px]/6 font-semibold">Your answer in words</Label>
              <p id="answer-help" className="text-sm text-muted-foreground">{onCamera ? (transcribe && canHear ? "Fix anything your browser misheard." : "Type your main points. The pointers use these words, not your video.") : "Write it the way you'd say it."}</p>
            </div>
            {cam.take && (
              <div className="flex flex-wrap gap-1">
                <Button variant="tertiary" size="sm" asChild><a href={cam.take.url} download={`practice-${at + 1}.${cam.take.type.includes("mp4") ? "mp4" : "webm"}`}><Download /> Save a copy</a></Button>
                <Button variant="tertiary" size="sm" onClick={cam.deleteTake}><Trash2 /> Delete video</Button>
              </div>
            )}
          </div>
          <Textarea id="answer" aria-describedby="answer-help" className="min-h-40 text-base leading-7" maxLength={6000} value={answer} onChange={(e) => { setAnswer(e.target.value); setChecked(false); setFeedback(null); }} />
          <div className="flex flex-wrap items-center gap-2">
            {ai && <Button disabled={asking || answer.trim().length < 20} onClick={() => void pointers()}>{asking ? "Listening back…" : "Get pointers"}</Button>}
            <Button variant={ai ? "secondary" : "default"} disabled={!answer.trim()} onClick={() => { setErr(null); setChecked(true); }}>Quick check</Button>
            <span className="text-sm text-muted-foreground">{ai ? "Pointers send only your words to the AI, for about 1¢. Quick check is free." : "Free. AI pointers are off in this copy."}</span>
          </div>
          {cam.take && <p className="text-sm text-muted-foreground">Your video is only in this tab. It&apos;s gone when you record again or move on.</p>}
          <ErrorNote text={err} />
        </Card>
      )}
      {(checked || feedback) && !cam.recording && (
        <div ref={results} tabIndex={-1} className="space-y-4 outline-none" aria-label="Pointers" role="region" data-testid="practice-results">
          {feedback && <Pointers f={feedback} />}
          {checked && (
            <Card className="gap-3 p-6">
              <h3 className="text-[15px]/6 font-semibold">Quick check</h3>
              <ul className="space-y-2 text-sm">{quickCheck(answer).map((c) => <Line key={c.text} ok={c.ok}>{c.text}</Line>)}</ul>
              <p className="text-sm text-muted-foreground">This only counts words. You&apos;re the judge of whether the story is good.</p>
            </Card>
          )}
        </div>
      )}
    </>
  );

  if (!onCamera) {
    return (
      <div className="max-w-2xl space-y-4">
        <Card className="gap-4 p-6">
          <div className="flex items-center justify-between gap-3 text-[13px]/5 text-muted-foreground"><span>Question {at + 1} of {questions.length}</span><span>{FROM[q.from]}</span></div>
          <div className="flex items-start gap-4">
            <span className="grid size-16 shrink-0 place-items-center rounded-2xl bg-accent"><BounceCharacter mood={mood} className="h-14" /></span>
            <div className="space-y-1">
              <h2 ref={title} tabIndex={-1} className="text-xl leading-7 outline-none" data-testid="practice-question">{q.text}</h2>
              <p className="text-sm text-muted-foreground">Shows: {q.shows}</p>
            </div>
          </div>
          <div><Button variant="tertiary" size="sm" onClick={() => say(q.text)}><Volume2 /> Hear it</Button></div>
          {starTips}
        </Card>
        {answerPanel}
        <div className="flex flex-wrap gap-2">
          <Button variant={checked || feedback ? "default" : "secondary"} onClick={() => go(at + 1)}>{last ? "Finish" : "Next question"}</Button>
          {!last && <Button variant="tertiary" onClick={finish}>End practice</Button>}
        </div>
      </div>
    );
  }

  // Fills the screen, like a video call.
  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-background" data-testid="practice-call">
      <div className="mx-auto flex min-h-full max-w-[1500px] flex-col gap-3 px-4 pt-3 lg:gap-4 lg:px-6 lg:pt-4">
        <div className="flex items-center justify-between gap-3 text-sm text-muted-foreground"><span className="font-medium text-foreground">Practice for {company}</span><span>Question {at + 1} of {questions.length}</span></div>
        <div className="mx-auto grid w-full gap-4 lg:max-w-[calc((100dvh-22rem)*3.6)] lg:grid-cols-2">
          <div className="relative aspect-[5/2] overflow-hidden rounded-2xl bg-accent lg:aspect-video" data-testid="bounce-tile">
            <BounceCharacter mood={mood} className="absolute inset-0 m-auto h-[84%]" />
            <Name>Bounce</Name>
          </div>
          <div className="relative aspect-video overflow-hidden rounded-2xl bg-foreground">
            {cam.take ? <video key={cam.take.url} src={cam.take.url} controls playsInline className="size-full object-contain" aria-label="Your recording" data-testid="practice-take" /> : <Preview stream={cam.stream} />}
            {!cam.take && cam.hidden && <p className="absolute inset-0 grid place-items-center text-background">Your camera is off</p>}
            {cam.recording && <span className="absolute top-3 left-3 inline-flex items-center gap-2 rounded-full bg-foreground/70 px-3 py-1 text-sm font-medium text-background tabular-nums"><span className="size-2.5 rounded-full bg-destructive" /> Recording {clock(cam.seconds)}</span>}
            {!cam.take && <Name>{cam.muted ? <><MicOff className="size-3.5 text-danger" aria-hidden /> You&apos;re muted</> : "You"}</Name>}
          </div>
        </div>
        <div className="mx-auto max-w-3xl space-y-1 text-center">
          <h2 ref={title} tabIndex={-1} className="text-lg! leading-7! lg:leading-8! outline-none lg:text-2xl!" data-testid="practice-question">{q.text}</h2>
          <p className="text-sm text-muted-foreground">{FROM[q.from]}. Shows: {q.shows}</p>
        </div>
        {(showTips || showAnswer) && <div className="mx-auto w-full max-w-5xl space-y-4">{showTips && starTips}{answerPanel}</div>}
        <div className="sticky bottom-0 z-10 -mx-4 mt-auto border-t bg-background/95 px-4 py-3 backdrop-blur lg:-mx-6">
          <ErrorNote text={cam.problem} />
          <div className="flex flex-wrap items-stretch justify-center gap-x-0 gap-y-2 lg:items-center lg:gap-3" role="group" aria-label="Call controls">
            {!cam.take && <Control icon={cam.muted ? MicOff : Mic} label={cam.muted ? "Unmute" : "Mute"} onClick={cam.toggleMic} />}
            {!cam.take && <Control icon={cam.hidden ? VideoOff : Video} label={cam.hidden ? "Start camera" : "Stop camera"} onClick={cam.toggleCamera} />}
            <Control icon={Volume2} label="Hear it" disabled={cam.recording} onClick={() => say(q.text)} />
            {cam.recording ? <Button size="lg" className="order-first w-full lg:order-none lg:w-auto" variant="destructive" onClick={cam.stop}><Square className="fill-current" /> Stop</Button>
              : <Button size="lg" className="order-first w-full lg:order-none lg:w-auto" variant={cam.take ? "secondary" : "default"} onClick={record}><Circle className="fill-current" /> {cam.take ? "Record again" : "Record my answer"}</Button>}
            <Control icon={Lightbulb} label={showTips ? "Hide tips" : "Story tips"} onClick={() => setTips(!showTips)} />
            <Control icon={SkipForward} label={last ? "Finish" : "Next question"} onClick={() => go(at + 1)} />
            <Control icon={PhoneOff} label="End practice" danger onClick={finish} />
          </div>
        </div>
      </div>
    </div>
  );
}

function Choice({ type = "radio", name, checked, onChange, label, help }: { type?: "radio" | "checkbox"; name?: string; checked: boolean; onChange: () => void; label: string; help?: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-3">
      <input type={type} name={name} checked={checked} onChange={onChange} className="mt-1 size-4 shrink-0 accent-primary" />
      <span><span className="block text-[15px]/6 font-medium">{label}</span>{help && <span className="block text-sm text-muted-foreground">{help}</span>}</span>
    </label>
  );
}

function Pointers({ f }: { f: Feedback }) {
  return (
    <Card className="gap-5 p-6">
      <div className="grid gap-4 sm:grid-cols-2">
        <div><h3 className="text-[15px]/6 font-semibold">What worked</h3><p className="mt-1 text-sm">{f.worked}</p></div>
        <div><h3 className="text-[15px]/6 font-semibold">One thing to try</h3><p className="mt-1 text-sm">{f.fix}</p></div>
      </div>
      <ul className="space-y-2 text-sm">{STAR.map((s) => <Line key={s.key} ok={f[s.key].there}><b>{s.label}.</b> {f[s.key].note}</Line>)}</ul>
      <p className="rounded-xl bg-accent px-4 py-3 text-sm text-accent-foreground"><b>Ask yourself:</b> {f.askYourself}</p>
    </Card>
  );
}
