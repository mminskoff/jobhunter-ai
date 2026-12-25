/* Example coaches, so people can try the pages. None of them are real, and every page says so.
   Real coaches will replace this file. Prices are placeholders. */

export const HELPS = [
  { id: "interviews", label: "Interviews" },
  { id: "resume", label: "Resume and story" },
  { id: "pay", label: "Pay and offers" },
  { id: "direction", label: "Choosing a direction" },
  { id: "confidence", label: "Confidence after a layoff" },
  { id: "networking", label: "Meeting people" },
] as const;
export type HelpId = (typeof HELPS)[number]["id"];
export const helpLabel = (id: string) => HELPS.find((h) => h.id === id)?.label ?? id;

/** How someone likes to be coached. */
export const STYLES = [
  { id: "gentle", label: "Gentle and steady" },
  { id: "direct", label: "Direct and practical" },
] as const;
export type StyleId = (typeof STYLES)[number]["id"];

export interface Coach {
  id: string; name: string; headline: string;
  helps: HelpId[];
  /** Ids from src/lib/profiles/industries.ts. */
  fields: string[];
  style: StyleId;
  languages: string[];
  /** Dollars for one session. */
  price: number; minutes: number;
  about: string; first: string; goodFor: string[];
  /** Days from today with openings, and the times. */
  openIn: number[]; times: string[];
}

export const COACHES: Coach[] = [
  { id: "nora", name: "Nora Example", headline: "Interview coach for design and tech", helps: ["interviews", "resume", "confidence"], fields: ["design", "tech", "product", "data", "it"], style: "direct", languages: ["English"], price: 120, minutes: 50,
    about: "I help people turn messy projects into short, clear stories. We practice out loud, a lot.", first: "Bring one job you want. We'll pick three stories and practice the first one.", goodFor: ["You freeze in interviews", "You have good work but can't explain it quickly"], openIn: [1, 2, 5], times: ["9:00 AM", "11:00 AM", "3:30 PM"] },
  { id: "luis", name: "Luis Example", headline: "Career coach for trades and driving", helps: ["direction", "resume", "networking"], fields: ["automotive", "trades", "construction", "manufacturing", "logistics"], style: "gentle", languages: ["English", "Spanish"], price: 80, minutes: 45,
    about: "I work with people who are good with their hands and not so fond of paperwork. We keep it simple.", first: "We'll talk about the work you've liked, then write down what to look for next.", goodFor: ["Your last shop closed", "You want to move into a lead role"], openIn: [1, 3, 4], times: ["7:30 AM", "12:00 PM", "6:00 PM"] },
  { id: "priya", name: "Priya Example", headline: "Offers, raises and hard conversations", helps: ["pay", "interviews"], fields: ["tech", "product", "data", "design", "office", "finance", "sales"], style: "direct", languages: ["English", "Hindi"], price: 150, minutes: 50,
    about: "Most people have never been taught to talk about pay. We write your words together, then say them until they feel normal.", first: "Bring your offer, or the job you hope makes one. We'll plan what to ask for.", goodFor: ["You have an offer now", "You always take the first number"], openIn: [2, 4, 6], times: ["10:00 AM", "1:00 PM", "5:30 PM"] },
  { id: "grace", name: "Grace Example", headline: "Steady support after a layoff", helps: ["confidence", "direction"], fields: [], style: "gentle", languages: ["English"], price: 95, minutes: 50,
    about: "Losing a job is a loss. We go at your pace and find one small next step each time.", first: "No homework. Tell me what happened, and what this week looks like.", goodFor: ["You feel stuck or worn out", "You aren't sure what you want next"], openIn: [1, 2, 3], times: ["9:30 AM", "2:00 PM", "4:00 PM"] },
  { id: "tomas", name: "Tomas Example", headline: "Healthcare and education careers", helps: ["resume", "interviews", "direction"], fields: ["healthcare", "education", "social"], style: "gentle", languages: ["English", "Portuguese"], price: 90, minutes: 45,
    about: "I help nurses, aides and teachers show the full weight of what they do.", first: "We'll read your resume together and fix the top third.", goodFor: ["You're changing settings or grade levels", "Your resume lists duties, not results"], openIn: [3, 5, 7], times: ["8:00 AM", "12:30 PM", "7:00 PM"] },
  { id: "wen", name: "Wen Example", headline: "Retail and hospitality to what's next", helps: ["networking", "direction", "interviews"], fields: ["retail", "hospitality", "beauty", "office"], style: "direct", languages: ["English", "Mandarin"], price: 75, minutes: 40,
    about: "You already know people skills. We work out who to talk to, and what to say.", first: "We'll list ten people you know and write the first message.", goodFor: ["You want to leave shift work", "You don't know where to start"], openIn: [1, 4, 5], times: ["10:30 AM", "1:30 PM", "8:00 PM"] },
];
export const coachById = (id: string) => COACHES.find((c) => c.id === id);

export interface CoachFilters { q?: string; help?: string; field?: string; language?: string; maxPrice?: number }
export function filterCoaches(f: CoachFilters): Coach[] {
  const q = f.q?.trim().toLowerCase();
  return COACHES.filter((c) =>
    (!f.help || c.helps.some((h) => h === f.help)) &&
    (!f.field || c.fields.length === 0 || c.fields.includes(f.field)) && // no fields means every field
    (!f.language || c.languages.includes(f.language)) &&
    (!f.maxPrice || c.price <= f.maxPrice) &&
    (!q || [c.name, c.headline, c.about, ...c.helps.map(helpLabel), ...c.goodFor].join(" ").toLowerCase().includes(q)));
}

/** "Help me choose": the best three, each with the reasons it was picked. */
export function chooseCoaches({ help, style, fields }: { help: string; style: string; fields: string[] }): { coach: Coach; why: string[] }[] {
  return COACHES.map((coach) => {
    const why: string[] = [];
    let n = 0;
    if (coach.helps.some((h) => h === help)) { n += coach.helps[0] === help ? 5 : 4; why.push(`Helps with ${helpLabel(help).toLowerCase()}`); }
    if (coach.fields.some((f) => fields.includes(f))) { n += 2; why.push("Knows your field"); } else if (!coach.fields.length) { n += 1; why.push("Works with every field"); }
    if (coach.style === style) { n += 1; why.push(STYLES.find((s) => s.id === style)!.label); }
    return { coach, why, n, fits: coach.helps.some((h) => h === help) };
  }).filter((x) => x.fits).sort((a, b) => b.n - a.n || a.coach.price - b.coach.price).slice(0, 3).map(({ coach, why }) => ({ coach, why }));
}

/** Open days as real dates, soonest first. */
export function openDays(c: Coach, now = new Date()): Date[] {
  return c.openIn.map((n) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + n, 12));
}
