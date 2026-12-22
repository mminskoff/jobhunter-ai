/* Little moments of encouragement. Anything on a page can call celebrate(); the host in the layout plays it
   (unless celebrations are turned off in Settings). */
import { APPLICATION_STATUSES, type ApplicationStatus } from "./types";

export type CelebrationKind = "applied" | "screen" | "interview" | "offer" | "followup" | "rejected";
export const CELEBRATE_EVENT = "jobhunter:celebrate";
/** Sent when the Settings toggle changes, so it takes effect without a reload. */
export const CELEBRATIONS_TOGGLED = "jobhunter:celebrations";

const FOR_STATUS: Partial<Record<ApplicationStatus, CelebrationKind>> = {
  Applied: "applied", "Recruiter Screen": "screen", Interviewing: "interview", Offer: "offer",
};

/** Which moment a status change deserves. Moving backward is a correction, so it plays nothing. */
export function celebrationFor(from: string, to: string): CelebrationKind | null {
  if (from === to) return null;
  if (to === "Rejected") return "rejected";
  const order = (s: string) => APPLICATION_STATUSES.indexOf(s as ApplicationStatus);
  if (from !== "Rejected" && from !== "Withdrawn" && order(to) < order(from)) return null;
  return FOR_STATUS[to as ApplicationStatus] ?? null;
}

export function celebrate(kind: CelebrationKind | null) {
  if (kind && typeof window !== "undefined") window.dispatchEvent(new CustomEvent(CELEBRATE_EVENT, { detail: kind }));
}

export const MESSAGES: Record<CelebrationKind, { title: string; body: string }[]> = {
  applied: [
    { title: "Good luck!", body: "It's on its way. That took effort, and you did it." },
    { title: "Sent!", body: "One more door knocked on. Fingers crossed." },
    { title: "Off it goes!", body: "The hard part is done. Take a breath." },
    { title: "You did it!", body: "Applying is the part you control, and you just did it." },
  ],
  screen: [
    { title: "They want to talk!", body: "Someone read your story and wants to hear more." },
    { title: "You got a call!", body: "Your resume did its job. Now they get to meet you." },
  ],
  interview: [
    { title: "Interview time!", body: "They see it too. Your prep notes are on the job page." },
    { title: "You're in the room!", body: "You earned this one. Go be yourself." },
  ],
  offer: [{ title: "You got an offer!", body: "All that work led here. Go celebrate." }],
  followup: [
    { title: "Nice follow-up!", body: "A short note keeps you on their mind." },
    { title: "Good nudge!", body: "That's one less thing to wonder about." },
  ],
  // Quiet on purpose: a note, no animation.
  rejected: [
    { title: "That one stings.", body: "It's one no, not a verdict on you. The next one is still out there." },
    { title: "Their loss.", body: "Take a minute if you need it. Your other applications are still moving." },
  ],
};
