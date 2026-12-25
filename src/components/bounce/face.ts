/* What moves Bounce's face while it talks and listens. The voice and the ears report here, and the drawing follows
   (character.tsx), so the page around it doesn't redraw many times a second. */

/** How wide and how tall the mouth is, next to its widest open shape. */
export type MouthShape = "shut" | "small" | "open" | "wide" | "round";
export const MOUTH: Record<MouthShape, [number, number]> = { shut: [0.85, 0.2], small: [0.72, 0.36], open: [0.92, 1], wide: [1.12, 0.55], round: [0.58, 0.82] };

/** The shape a mouth makes near this spot in the words. English spelling is loose, so this only has to look right. */
export function shapeAt(text: string, at: number): MouthShape {
  const c = (text[Math.floor(at)] ?? " ").toLowerCase();
  if (c === "a") return "open";
  if ("eiy".includes(c)) return "wide";
  if ("ouwq".includes(c)) return "round";
  if (/[a-z0-9]/.test(c)) return "mbp".includes(c) ? "shut" : "small";
  return "shut";
}

type Listener<T> = (v: T) => void;
function channel<T>() {
  const all = new Set<Listener<T>>();
  return { tell: (v: T) => all.forEach((f) => f(v)), on: (f: Listener<T>) => { all.add(f); return () => { all.delete(f); }; } };
}
/** The mouth's shape right now. */
export const mouth = channel<MouthShape>();
/** Their voice was just heard. */
export const heard = channel<void>();

const TICK_MS = 80, LETTERS_A_SECOND = 14.5, PAUSE_MS = 240;

/** Moves the mouth through the words. `word` jumps to where the voice really is, when the browser says. */
export function moveMouth(text: string) {
  let at = 0, hold = 0;
  const timer = setInterval(() => {
    if (hold > 0) { hold -= TICK_MS; return; }
    mouth.tell(shapeAt(text, at));
    if (/[.?!,;:]/.test(text[Math.floor(at)] ?? "")) hold = PAUSE_MS;
    at += (LETTERS_A_SECOND * TICK_MS) / 1000;
  }, TICK_MS);
  return { word: (i: number) => { at = i; hold = 0; }, stop: () => { clearInterval(timer); mouth.tell("shut"); } };
}
