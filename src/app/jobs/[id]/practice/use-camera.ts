"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/* The small part of the browser's speech-to-text we use. TypeScript doesn't ship types for it. */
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

function cameraProblem(e: unknown): string {
  const name = (e as DOMException).name;
  if (name === "NotAllowedError") return "Your browser didn't let us use the camera and microphone. Allow them in the address bar, then try again. Or answer by typing.";
  if (name === "NotFoundError") return "We couldn't find a camera and microphone. Plug them in and try again, or answer by typing.";
  if (name === "NotReadableError") return "Another app may be using your camera. Close it and try again, or answer by typing.";
  return "The camera didn't start. Try again, or answer by typing.";
}

/** Camera, recording and optional speech-to-text. The recording is kept in this tab's memory and is never uploaded. */
export function useCamera({ transcribe, onWords }: { transcribe: boolean; onWords: (text: string) => void }) {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [muted, setMuted] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [recording, setRecording] = useState(false);
  const [seconds, setSeconds] = useState(0);
  const [take, setTake] = useState<{ url: string; type: string } | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const live = useRef<MediaStream | null>(null);
  const recorder = useRef<MediaRecorder | null>(null);
  const speech = useRef<Recognition | null>(null);
  const takeUrl = useRef<string | null>(null);
  const turn = useRef(0); // goes up when a recording is dropped, so late video or words from it are ignored

  const deleteTake = useCallback(() => {
    turn.current++;
    if (takeUrl.current) URL.revokeObjectURL(takeUrl.current);
    takeUrl.current = null;
    setTake(null);
    setSeconds(0);
  }, []);
  const stop = useCallback(() => {
    const s = speech.current;
    speech.current = null; // so it doesn't start itself again
    s?.stop();
    if (recorder.current?.state === "recording") recorder.current.stop();
    setRecording(false);
  }, []);
  const turnOff = useCallback(() => {
    stop();
    live.current?.getTracks().forEach((t) => t.stop());
    live.current = null;
    setStream(null);
  }, [stop]);

  // Leaving the page turns the camera off and drops the recording.
  const gone = useRef(false);
  useEffect(() => {
    gone.current = false;
    return () => {
      gone.current = true;
      speech.current?.abort();
      speech.current = null;
      if (recorder.current?.state === "recording") recorder.current.stop();
      live.current?.getTracks().forEach((t) => t.stop());
      if (takeUrl.current) URL.revokeObjectURL(takeUrl.current);
    };
  }, []);
  useEffect(() => {
    if (!recording) return;
    const from = Date.now();
    const t = setInterval(() => setSeconds(Math.floor((Date.now() - from) / 1000)), 250);
    return () => clearInterval(t);
  }, [recording]);

  async function turnOn(): Promise<boolean> {
    setProblem(null);
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new DOMException("", "NotSupportedError");
      const s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, facingMode: "user" }, audio: true });
      if (gone.current) { s.getTracks().forEach((t) => t.stop()); return false; }
      live.current = s;
      setStream(s);
      setMuted(false);
      setHidden(false);
      return true;
    } catch (e) {
      setProblem(cameraProblem(e));
      return false;
    }
  }

  function record() {
    if (!live.current) return;
    deleteTake();
    setProblem(null);
    const mine = turn.current;
    const chunks: Blob[] = [];
    const r = new MediaRecorder(live.current);
    r.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
    r.onstop = () => {
      if (gone.current || mine !== turn.current || !chunks.length) return;
      takeUrl.current = URL.createObjectURL(new Blob(chunks, { type: r.mimeType }));
      setTake({ url: takeUrl.current, type: r.mimeType });
    };
    recorder.current = r;
    r.start();
    setRecording(true);
    if (transcribe && !muted) listen();
  }

  /** Muting also stops speech-to-text, which listens to the microphone on its own. */
  function toggleMic() {
    const next = !muted;
    live.current?.getAudioTracks().forEach((t) => { t.enabled = !next; });
    setMuted(next);
    if (next) { const s = speech.current; speech.current = null; s?.abort(); } else if (recording && transcribe) listen();
  }
  function toggleCamera() {
    live.current?.getVideoTracks().forEach((t) => { t.enabled = hidden; });
    setHidden(!hidden);
  }

  function listen() {
    const R = recognizer();
    if (!R) return;
    const mine = turn.current;
    const s = new R();
    s.continuous = true;
    s.interimResults = false;
    s.lang = "en-US";
    s.onresult = (e) => {
      if (mine !== turn.current) return;
      let text = "";
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) text += e.results[i][0].transcript;
      if (text.trim()) onWords(text.trim());
    };
    s.onerror = (e) => {
      if (e.error === "no-speech" || e.error === "aborted") return;
      speech.current = null;
      setProblem("Turning speech into text stopped working. Your video is still recording, and you can type your answer after.");
    };
    // Browsers stop listening after a pause, so start again while still recording.
    s.onend = () => { if (speech.current === s) try { s.start(); } catch { speech.current = null; } };
    speech.current = s;
    s.start();
  }

  return { stream, muted, hidden, toggleMic, toggleCamera, recording, seconds, take, problem, turnOn, turnOff, record, stop, deleteTake };
}
