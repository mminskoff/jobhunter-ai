// Shared data models for the JobHunter orchestrator and its six capabilities.

export type AtsProvider = "greenhouse" | "lever" | "ashby" | "workday" | "eightfold" | "apple" | "adzuna";
/** Career-site connectors (not classic ATS job-board APIs). */
export const CAREER_SITE_PROVIDERS = ["workday", "eightfold", "apple"] as const;
export type RemoteType = "remote" | "hybrid" | "onsite" | "unknown";

/** A job normalized from any source (ATS feed or manual entry). */
export interface NormalizedJob {
  companyName: string;
  title: string;
  description: string; // plain text
  descriptionHtml?: string | null;
  responsibilities: string[];
  requirements: string[];
  preferred: string[];
  salaryMin?: number | null;
  salaryMax?: number | null;
  currency?: string | null;
  payPeriod?: "year" | "hour" | "month" | null;
  location?: string | null;
  remoteType: RemoteType;
  sourceUrl?: string | null;
  applyUrl?: string | null;
  atsProvider: AtsProvider | "manual";
  providerJobId?: string | null;
  rawSource?: unknown;
  /** Details weren't fetched again because the job is already saved: only confirm it's still open. */
  partial?: boolean;
}

export type FeedOutcome =
  | { kind: "ok"; jobs: NormalizedJob[]; total: number }
  | { kind: "invalid_board"; message: string }
  | { kind: "rate_limited"; message: string }
  | { kind: "feed_error"; message: string }
  | { kind: "unsupported"; message: string };

/* ---------------- Career profile ---------------- */

export type FactStatus = "verified" | "user_confirmed" | "unverified" | "ai_suggestion";

export interface Fact {
  id: string;
  text: string; // may contain **bold** markup for rendering
  sourceRef: string; // e.g. "Michael_Minskoff_2026.pdf · p1 · Experience > Amazon Business #2"
  status: FactStatus;
  ambiguous?: boolean;
  reviewNote?: string;
}

export interface Role {
  id: string;
  unit: string; // e.g. "Amazon Business"
  title: string;
  dates?: string;
  bullets: Fact[];
}

export interface Employer {
  id: string;
  name: string;
  dates: string;
  roles: Role[];
}

export interface EarlierRole {
  id: string;
  company: string;
  title: string;
  dates: string;
  fact: Fact; // description text
}

export interface SkillGroup {
  id: string;
  label: string;
  fact: Fact; // comma/semicolon separated items
}

export interface MasterProfile {
  contact: { name: string; headline: string; website: string; email: string; phone: string };
  summary: Fact;
  employers: Employer[];
  earlierLabel: string;
  earlier: EarlierRole[];
  skills: SkillGroup[];
  recognition: Fact[];
  education: Fact[];
  additions: Fact[]; // user-confirmed additions / AI suggestions not in the original resume
  extractionWarnings: string[];
}

/** A resume document (same shape as the profile, used for original and tailored versions). */
export type ResumeDoc = Omit<MasterProfile, "additions" | "extractionWarnings">;

/* ---------------- Matching ---------------- */

export interface MatchWeights {
  role: number;
  skills: number;
  seniority: number;
  domain: number;
  compensation: number;
  location: number;
}

export interface MatchComponent {
  key: keyof MatchWeights;
  label: string;
  score: number | null; // null = unknown (excluded from weighting)
  weight: number;
  detail: string;
}

export interface MatchResult {
  score: number;
  rank: number; // unrounded score (after caps) so equal displayed scores still sort by real fit
  outsideLocations?: boolean; // not in your places and not remote you can take; hidden from Jobs by default
  priority: "High" | "Medium" | "Low";
  components: MatchComponent[];
  matching: string[];
  missing: string[];
  unknowns: string[];
  explanation: string;
  roleFamily: string | null;
  seniority: string;
}

/* ---------------- Tailoring ---------------- */

export interface JobAnalysis {
  keywords: { term: string; weight: number; inProfile: boolean }[];
  domains: string[];
  topRequirements: string[];
  seniority: string;
  roleFamily: string | null;
}

export type ChangeKind = "modified" | "reordered" | "added" | "removed" | "summary" | "skills";
export type ChangeDecision = "pending" | "accepted" | "rejected";

export interface ClaimIssue {
  severity: "block" | "warn";
  message: string;
}

export interface JudgeCheck {
  key: string;
  label: string;
  ok: boolean;
  note: string;
}

export interface JudgeReview {
  verdict: "safe" | "check" | "unsafe";
  checks: JudgeCheck[];
  jobFit: number; // 1–5, relevance gain for this job (quality, not trust)
  summary: string;
  model: string;
  forText?: string; // the exact wording that was judged
}

/** One reviewable change, keyed to a location in the resume. */
export interface ResumeChange {
  id: string;
  kind: ChangeKind;
  location: string; // human label e.g. "Amazon Business · bullet"
  targetId: string; // fact id or container id
  original: string;
  proposed: string;
  sourceFactIds: string[];
  rationale: string;
  issues: ClaimIssue[];
  decision: ChangeDecision;
  editedText?: string;
  userConfirmed?: boolean; // user attests an edited/flagged claim is true
  userCreated?: boolean; // change exists only because the user edited a bullet; restoring removes it
  review?: JudgeReview; // LLM-as-judge trust review of the proposed wording
  editReview?: JudgeReview; // review of the user's edited wording (valid only while forText === editedText)
  // for reorder changes
  originalOrder?: string[];
  proposedOrder?: string[];
}

export interface TailorProposal {
  method: "llm" | "deterministic";
  model?: string;
  changes: ResumeChange[];
  notes: string[];
}

export const APPLICATION_STATUSES = [
  "Discovered",
  "Interested",
  "Resume Drafted",
  "Ready to Apply",
  "Applied",
  "Recruiter Screen",
  "Interviewing",
  "Offer",
  "Rejected",
  "Withdrawn",
] as const;

/** Sent and still open. The "applied" number on Overview and the "All applied" list both use this, so they match. */
export const APPLIED_STATUSES = ["Applied", "Recruiter Screen", "Interviewing", "Offer"];
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];
