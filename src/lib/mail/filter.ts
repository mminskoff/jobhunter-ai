/* Job-email filter: decides, from the sender and subject alone, whether a message is about your job search.
   Anything that fails this check is never downloaded past its headers and never reaches the AI. */

/** Hiring systems that send candidate email. */
export const ATS_DOMAINS = [
  "greenhouse.io", "greenhouse-mail.io", "lever.co", "hire.lever.co", "ashbyhq.com", "myworkday.com", "myworkdayjobs.com", "workday.com",
  "eightfold.ai", "smartrecruiters.com", "icims.com", "jobvite.com", "workablemail.com", "workable.com", "bamboohr.com",
  "successfactors.com", "taleo.net", "oraclecloud.com", "gem.com", "goodtime.io", "calendly.com", "rippling.com", "dover.com",
  "paradox.ai", "phenom.com", "breezy.hr", "recruitee.com", "teamtailor.com", "jazzhr.com", "pinpointhq.com",
];

/** Words that mark a message as about a candidacy, not a receipt or newsletter. */
const RECRUITING = /\b(interview|application|applied|applying|candidate|candidacy|recruit(er|ing)?|talent|hiring|position|role|opportunit(y|ies)|phone screen|screening|next steps|offer|your profile|portfolio|onsite|on-site|availability|schedule|scheduling)\b/i;
/** Bulk mail that mentions jobs but is not about one of yours. */
const BULK = /\b(job alert|jobs? (for|matching) you|new jobs|recommended jobs|newsletter|webinar|unsubscribe from (job )?alerts|weekly digest|is hiring|new match|jobs you may|similar jobs|apply now)\b/i;
/** Job boards and networks: their mail is alerts and promotions, never your actual application. */
export const JOB_BOARD_DOMAINS = [
  "linkedin.com", "theladders.com", "indeed.com", "indeedemail.com", "glassdoor.com", "ziprecruiter.com", "wellfound.com", "angel.co",
  "builtin.com", "otta.com", "welcometothejungle.com", "dice.com", "monster.com", "hired.com", "simplyhired.com", "talent.com",
  "designproject.io", "dribbble.com", "behance.net", "jobright.ai", "jobgether.com", "hiringcafe.com", "careerbuilder.com",
];

export interface MailHeader {
  fromAddress: string;
  fromName: string;
  subject: string;
}

export interface TrackedJob {
  id: string;
  companyName: string;
  title: string;
  website?: string | null;
  status: string;
}

export const domainOf = (address: string) => address.toLowerCase().split("@")[1]?.trim() ?? "";

export function isAtsSender(address: string): boolean {
  const d = domainOf(address);
  return ATS_DOMAINS.some((a) => d === a || d.endsWith("." + a));
}

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

/** Company name variants worth matching: "PayPal Holdings, Inc." also matches "PayPal". */
export function companyKeys(name: string): string[] {
  const base = norm(name);
  const short = norm(name.replace(/\b(inc|llc|ltd|corp|corporation|co|holdings|group|technologies|technology|labs|the)\b\.?/gi, " "));
  return [...new Set([base, short].filter((k) => k.length >= 3))];
}

export function websiteDomain(website?: string | null): string | null {
  if (!website) return null;
  try {
    return new URL(website.startsWith("http") ? website : `https://${website}`).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

/** The tracked job this message is about, or null. Sender domain beats name mentions; ties go to the most advanced application. */
export function matchJob(h: MailHeader, jobs: TrackedJob[], bodyText = ""): TrackedJob | null {
  const d = domainOf(h.fromAddress);
  const hay = ` ${norm(`${h.fromName} ${h.subject} ${bodyText.slice(0, 4000)}`)} `;
  const scored = jobs
    .map((j) => {
      const site = websiteDomain(j.website);
      let score = 0;
      if (site && (d === site || d.endsWith("." + site))) score += 3;
      if (companyKeys(j.companyName).some((k) => hay.includes(` ${k} `))) score += 2;
      if (score && hay.includes(` ${norm(j.title)} `)) score += 1;
      return { j, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || statusRank(b.j.status) - statusRank(a.j.status));
  return scored[0]?.j ?? null;
}

const RANK = ["Discovered", "Interested", "Resume Drafted", "Ready to Apply", "Applied", "Recruiter Screen", "Interviewing", "Offer"];
const statusRank = (s: string) => RANK.indexOf(s);

/**
 * Header-only gate. A message passes if it comes from a hiring system, or names a company you're tracking
 * (in the sender or subject) and reads like recruiting rather than a receipt or alert.
 */
export function isJobMail(h: MailHeader, jobs: TrackedJob[]): boolean {
  if (BULK.test(h.subject)) return false;
  const d = domainOf(h.fromAddress);
  if (JOB_BOARD_DOMAINS.some((b) => d === b || d.endsWith("." + b))) return false;
  if (isAtsSender(h.fromAddress)) return true;
  if (!RECRUITING.test(h.subject) && !/recruit|talent|careers|jobs|hiring|people/i.test(h.fromAddress + " " + h.fromName)) return false;
  return matchJob(h, jobs) !== null;
}

export type MailKind = "interview" | "canceled" | "rejection" | "next_steps" | "applied" | "other";

/** A canceled meeting: never added to the calendar, and removes the old event. */
export const isCanceled = (subject: string) => /^\s*(canceled|cancelled|cancellation)\b|\b(event|invitation|interview) (canceled|cancelled)\b/i.test(subject);

/** A first call with a recruiter rather than an interview with the team. */
export const isRecruiterScreen = (text: string) => /\b(phone screen|recruiter (screen|call|chat)|intro(ductory)? call|initial (call|conversation|screen)|screening call)\b/i.test(text);

/** Free rule-based read of what the email means. The AI refines this when it's on. */
export function classifyRules(subject: string, body: string): MailKind {
  if (isCanceled(subject)) return "canceled";
  const t = `${subject}\n${body}`.toLowerCase();
  if (/(unfortunately|regret to inform|not (be )?moving forward|decided not to (move|proceed)|move forward with other|pursue other candidates|other candidates whose|position has been filled|will not be (moving|proceeding)|not selected)/.test(t)) return "rejection";
  if (/(interview (confirmation|scheduled|invitation|request)|invitation:|you('| a)re invited|schedule (a|an|your) (call|interview|chat|time)|phone screen|video (call|interview)|zoom\.us\/j|teams\.microsoft\.com\/l\/meetup|meet\.google\.com|calendly\.com|goodtime\.io)/.test(t)) return "interview";
  if (/(thank you for (applying|your application|your interest)|we('| ha)ve received your application|application (received|submitted|confirmation))/.test(t)) return "applied";
  if (/(next steps|availability|would love to (chat|connect|talk)|take-home|design exercise|portfolio (review|presentation))/.test(t)) return "next_steps";
  return "other";
}

export interface Meeting {
  start: Date;
  end: Date;
  location: string | null;
  summary: string | null;
}

/** Reads a calendar invite (.ics) attached to the email. Times are UTC ("Z") or local to the Mac. */
export function parseIcs(ics: string): Meeting | null {
  const text = ics.replace(/\r?\n[ \t]/g, "");
  const event = text.match(/BEGIN:VEVENT[\s\S]*?END:VEVENT/)?.[0];
  if (!event) return null;
  const line = (name: string) => event.match(new RegExp(`^${name}((?:;[^:\\n]*)?):(.*)$`, "m"));
  const field = (name: string) => line(name)?.[2]?.trim() ?? null;
  const when = (name: string) => {
    const m = line(name);
    return m ? icsDate(m[2].trim(), m[1].match(/TZID=([^;:]+)/)?.[1] ?? null) : null;
  };
  const start = when("DTSTART");
  if (!start) return null;
  const end = when("DTEND") ?? new Date(start.getTime() + 30 * 60_000);
  const unescape = (s: string | null) => (s ? s.replace(/\\n/g, " ").replace(/\\([,;\\])/g, "$1").trim() : null);
  return { start, end, location: unescape(field("LOCATION")), summary: unescape(field("SUMMARY")) };
}

function icsDate(v: string, tzid: string | null): Date | null {
  const m = v.match(/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/);
  if (!m) return null;
  const [, y, mo, d, h = "0", mi = "0", s = "0", z] = m;
  if (z) return new Date(Date.UTC(+y, +mo - 1, +d, +h, +mi, +s));
  if (tzid) return zonedTime(+y, +mo, +d, +h, +mi, tzid.replace(/^"|"$/g, ""));
  return new Date(+y, +mo - 1, +d, +h, +mi, +s);
}

/** First meeting link in the text (Zoom, Meet, Teams, Webex, Chime). */
export function meetingLink(text: string): string | null {
  return text.match(/https?:\/\/[^\s<>"')]*(zoom\.us\/j|meet\.google\.com|teams\.microsoft\.com\/l\/meetup|webex\.com\/meet|webex\.com\/[a-z0-9]+\/j|chime\.aws)[^\s<>"')]*/i)?.[0]?.replace(/[.,;:!?]+$/, "") ?? null;
}

/** Status the application should move to, if any. Rejection always applies; the others only move forward. */
export function statusFor(kind: MailKind): { status: string; forwardOnly: boolean } | null {
  if (kind === "rejection") return { status: "Rejected", forwardOnly: false };
  if (kind === "interview") return { status: "Interviewing", forwardOnly: true };
  if (kind === "next_steps") return { status: "Recruiter Screen", forwardOnly: true };
  if (kind === "applied") return { status: "Applied", forwardOnly: true };
  return null;
}

/** Wall-clock time in an IANA time zone ("America/Los_Angeles") to the real instant. */
/** Outlook and Exchange invites name zones the Windows way. */
const WINDOWS_ZONES: Record<string, string> = {
  "pacific standard time": "America/Los_Angeles", "mountain standard time": "America/Denver", "us mountain standard time": "America/Phoenix",
  "central standard time": "America/Chicago", "eastern standard time": "America/New_York", "us eastern standard time": "America/Indiana/Indianapolis",
  "alaskan standard time": "America/Anchorage", "hawaiian standard time": "Pacific/Honolulu", "atlantic standard time": "America/Halifax",
  "gmt standard time": "Europe/London", "greenwich standard time": "Atlantic/Reykjavik", "w. europe standard time": "Europe/Berlin",
  "romance standard time": "Europe/Paris", "central europe standard time": "Europe/Budapest", "india standard time": "Asia/Kolkata",
  "utc": "UTC", "coordinated universal time": "UTC",
  pst: "America/Los_Angeles", pdt: "America/Los_Angeles", pacific: "America/Los_Angeles", mst: "America/Denver", mdt: "America/Denver",
  cst: "America/Chicago", cdt: "America/Chicago", est: "America/New_York", edt: "America/New_York", eastern: "America/New_York", et: "America/New_York", pt: "America/Los_Angeles",
};

export function zonedTime(y: number, mo: number, d: number, h: number, mi: number, zone: string): Date {
  const timeZone = WINDOWS_ZONES[zone.trim().toLowerCase()] ?? zone.trim();
  const guess = Date.UTC(y, mo - 1, d, h, mi);
  try {
    const offsetAt = (t: number) => {
      const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(t)).map((x) => [x.type, x.value]));
      return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - t;
    };
    const first = guess - offsetAt(guess);
    return new Date(guess - offsetAt(first));
  } catch {
    return new Date(y, mo - 1, d, h, mi); // unknown zone: treat as this Mac's time
  }
}
