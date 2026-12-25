"use client";
import { moveMouth } from "@/components/bounce/face";

/* Bounce's voice: the browser's own, so it's free. Only voices on the person's device, because a follow-up can repeat their words. */
function pickVoice(): SpeechSynthesisVoice | undefined {
  const here = window.speechSynthesis.getVoices().filter((v) => v.localService && v.lang.startsWith("en"));
  return here.find((v) => /natural|premium|enhanced/i.test(v.name)) ?? here.find((v) => v.lang === "en-US" && /samantha|aria|jenny|ava|allison/i.test(v.name)) ?? here.find((v) => v.lang === "en-US" && v.default);
}

/** Some phones only allow sound that starts with a tap, so call this inside the tap. */
export function warmUp() {
  window.speechSynthesis?.getVoices();
  window.speechSynthesis?.speak(new SpeechSynthesisUtterance(""));
}
export const hush = () => window.speechSynthesis?.cancel();

/** Says it, and finishes when it's been said. With sound off or missing, it waits long enough to read it. */
export function speak(text: string, aloud = true): Promise<void> {
  const reading = 600 + text.length * 45;
  const s = window.speechSynthesis;
  return new Promise((done) => {
    if (!aloud || !s) { const lips = moveMouth(text); setTimeout(() => { lips.stop(); done(); }, reading); return; }
    s.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.rate = 0.97;
    const voice = pickVoice();
    if (voice) u.voice = voice;
    let started = false;
    let lips: ReturnType<typeof moveMouth> | undefined;
    const from = Date.now();
    const finish = () => { clearInterval(check); lips?.stop(); done(); };
    // Some browsers never say when they finish, so look too.
    const check = setInterval(() => {
      const quiet = !s.speaking && !s.pending;
      if ((started && quiet) || (!started && Date.now() - from > reading) || Date.now() - from > reading * 3 + 5000) finish();
    }, 300);
    u.onstart = () => { started = true; lips ??= moveMouth(text); };
    u.onboundary = (e) => { if (e.name === "word") lips?.word(e.charIndex); };
    u.onend = finish;
    u.onerror = (e) => { if (e.error === "canceled" || e.error === "interrupted") finish(); }; // otherwise leave time to read it
    s.speak(u);
  });
}
