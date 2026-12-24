"use client";

/* Bounce's ears: the browser's speech-to-text. TypeScript doesn't ship types for it, so this names the small part we use. */
interface Recognition {
  continuous: boolean; interimResults: boolean; lang: string;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null;
  start(): void; stop(): void; abort(): void;
}
const recognizer = (): (new () => Recognition) | undefined => {
  const w = window as unknown as Record<string, new () => Recognition>;
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};
export const canTranscribe = () => typeof window !== "undefined" && Boolean(recognizer());

export class Ears {
  private now: Recognition | null = null;
  /** Words the browser has heard but isn't sure of yet. */
  private unsure = "";
  constructor(private on: { words: (text: string) => void; sound?: () => void; broken: () => void }) {}

  start() {
    const R = recognizer();
    if (!R || this.now) return;
    const r = new R();
    r.continuous = true;
    r.interimResults = true;
    r.lang = "en-US";
    r.onresult = (e) => {
      let sure = "", unsure = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const text = e.results[i][0].transcript;
        if (e.results[i].isFinal) sure += text; else unsure += text;
      }
      this.unsure = unsure.trim();
      if (sure.trim()) this.on.words(sure.trim());
      if (sure.trim() || unsure.trim()) this.on.sound?.();
    };
    r.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return;
      this.now = null;
      this.on.broken();
    };
    // Browsers stop listening after a pause, so start again until told to stop.
    r.onend = () => {
      if (this.now !== r) return;
      this.keepUnsure();
      try { r.start(); } catch { this.now = null; this.on.broken(); }
    };
    this.now = r;
    try { r.start(); } catch { this.now = null; this.on.broken(); }
  }

  /** Stop, and wait a moment for the last words to arrive. */
  stop(): Promise<void> {
    const r = this.now;
    this.now = null;
    if (!r) return Promise.resolve();
    return new Promise((done) => {
      const finish = () => { clearTimeout(late); r.onend = null; r.onresult = null; this.keepUnsure(); done(); };
      const late = setTimeout(finish, 1200);
      r.onend = finish;
      r.stop();
    });
  }

  /** Stop and drop anything not heard yet. */
  abort() {
    const r = this.now;
    this.now = null;
    this.unsure = "";
    if (r) { r.onresult = null; r.onend = null; r.abort(); }
  }

  private keepUnsure() {
    if (this.unsure) this.on.words(this.unsure);
    this.unsure = "";
  }
}
