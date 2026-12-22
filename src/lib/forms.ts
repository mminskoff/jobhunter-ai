/* Checks shared by every form. Each returns a message that says how to fix the problem, or undefined when it's fine.
   Forms follow Nielsen Norman Group's guidance: see src/components/form-field.tsx. */

export const needed = (v: string, message: string): string | undefined => (v.trim() ? undefined : message);

/** Empty is fine here: use `needed` as well when the email is required. */
export function emailProblem(v: string): string | undefined {
  const t = v.trim();
  if (!t || /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(t)) return undefined;
  return t.includes("@") ? "Check the part after the @. It should look like name@example.com." : "Add the @ and the rest of the address, like name@example.com.";
}

export const PASSWORD_MIN = 8;
export function passwordProblem(v: string): string | undefined {
  if (!v) return "Enter a password.";
  if (v.length < PASSWORD_MIN) return `Add ${PASSWORD_MIN - v.length} more character${PASSWORD_MIN - v.length === 1 ? "" : "s"}. It needs at least ${PASSWORD_MIN}.`;
  // Longer ones are cut off when they're stored.
  return new TextEncoder().encode(v).length > 72 ? "That's too long. Use 72 characters or fewer." : undefined;
}

/** Any punctuation is accepted; only the number of digits matters. */
export function phoneProblem(v: string): string | undefined {
  const digits = v.replace(/\D/g, "").length;
  if (!v.trim() || (digits >= 7 && digits <= 15)) return undefined;
  return digits < 7 ? "This looks too short. Include the area code." : "This looks too long. Enter one phone number.";
}

export function linkProblem(v: string): string | undefined {
  const t = v.trim();
  if (!t) return undefined;
  try {
    if (/^https?:$/.test(new URL(t).protocol)) return undefined;
  } catch {
    /* not a link */
  }
  return "Paste the full link, starting with https://.";
}

/** The clean address of a LinkedIn profile ("linkedin.com/in/name"), or null when it isn't one. */
export function linkedInProfileUrl(v: string): string | null {
  const t = v.trim();
  try {
    const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
    const slug = /^\/in\/([^/]+)/i.exec(u.pathname)?.[1];
    return slug && /(^|\.)linkedin\.com$/i.test(u.hostname) ? `https://www.linkedin.com/in/${slug}` : null;
  } catch {
    return null;
  }
}

/** Empty is fine: the link is optional. */
export function linkedInUrlProblem(v: string): string | undefined {
  return !v.trim() || linkedInProfileUrl(v) ? undefined : "This isn't a LinkedIn profile link. Open their profile and copy the address, like linkedin.com/in/their-name.";
}

/** "me.com" and "https://me.com" are both fine. */
export function websiteProblem(v: string): string | undefined {
  return !v.trim() || /^(https?:\/\/)?[^\s/@]+\.[^\s/@.]{2,}(\/\S*)?$/i.test(v.trim()) ? undefined : "Check the address. It should look like yourname.com.";
}

export function payRangeProblem(min: string, max: string): string | undefined {
  if (Number(min) < 0 || Number(max) < 0) return "Pay can't be below zero.";
  return min && max && Number(max) < Number(min) ? "The highest pay is lower than the lowest pay. Check both numbers." : undefined;
}

/** Moves to the first field with a problem, so nobody has to hunt for it. */
export function focusFirstProblem(root: ParentNode = document) {
  const el = root.querySelector<HTMLElement>('[aria-invalid="true"], [data-problem="true"]');
  const target = el?.matches("input, textarea, select, button") ? el : el?.querySelector<HTMLElement>("button, input") ?? el;
  el?.scrollIntoView({ block: "center", behavior: "smooth" });
  target?.focus({ preventScroll: true });
}
