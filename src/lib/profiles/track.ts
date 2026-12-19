/* How a profile's search differs from the original design search. */
import { classifyRole } from "../roles";
import type { AppSettings } from "../settings";
import type { FetchOptions } from "../scout/connectors";

export const isGeneral = (s: AppSettings) => s.track.kind === "general";

/** Feed options for this profile: design profiles keep the built-in design filter. */
export function feedOptions(s: AppSettings): FetchOptions {
  if (!isGeneral(s)) return {};
  return { keep: (title) => classifyRole(title, s.roles) !== null, searches: s.track.roles.slice(0, 6) };
}

/** Short noun for the jobs this profile looks for, e.g. "design" or "Automotive Technician". */
export function jobNoun(s: AppSettings): string {
  if (!isGeneral(s)) return "design";
  return s.track.roles.length === 1 ? s.track.roles[0] : "matching";
}
