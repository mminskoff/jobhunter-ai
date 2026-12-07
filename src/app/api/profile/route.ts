import { handle, ok } from "@/lib/api";
import { getProfile, saveProfile } from "@/lib/profile/store";
import { allFacts } from "@/lib/profile/parse";
import { rescoreAll } from "@/lib/jobs/store";
import type { Fact, FactStatus } from "@/lib/types";
import { localDate } from "@/lib/text";

export const GET = handle(async () => ok(await getProfile()));

/**
 * PATCH actions:
 *  { action: "updateFact", id, text?, status? }
 *  { action: "addFact", text, status: "user_confirmed" | "ai_suggestion" | "unverified" }
 *  { action: "removeAddition", id }
 *  { action: "updateContact", contact }
 */
export const PATCH = handle(async (req: Request) => {
  const b = await req.json();
  const p = await getProfile();
  if (!p) throw new Error("No master profile — import your resume first.");
  if (b.action === "updateFact") {
    const f = allFacts(p).find((x) => x.id === b.id);
    if (!f) throw new Error("Fact not found");
    if (typeof b.text === "string" && b.text.trim() !== f.text) {
      f.text = b.text.trim();
      // Edited text is no longer a verbatim resume fact: it becomes user-confirmed (never silently "verified").
      if (f.status === "verified") f.status = "user_confirmed";
      f.sourceRef = `${f.sourceRef} · edited by you ${localDate()}`;
    }
    if (b.status) {
      const s = b.status as FactStatus;
      if (s === "verified" && !/\.(pdf|docx) · p\d/.test(f.sourceRef)) throw new Error("Only facts extracted from the resume can be 'verified'. Use 'user confirmed' for your own additions.");
      f.status = s;
      if (s !== "unverified") f.ambiguous = false;
    }
  } else if (b.action === "addFact") {
    const text = String(b.text ?? "").trim();
    if (!text) throw new Error("Text is required");
    const status: FactStatus = b.status === "user_confirmed" ? "user_confirmed" : b.status === "ai_suggestion" ? "ai_suggestion" : "unverified";
    const n = p.additions.length + 1;
    const fact: Fact = { id: `ADD-${n}-${Date.now().toString(36).slice(-4)}`, text, sourceRef: `Added by you ${localDate()}`, status };
    p.additions.push(fact);
  } else if (b.action === "removeAddition") {
    p.additions = p.additions.filter((a) => a.id !== b.id);
  } else if (b.action === "updateContact") {
    p.contact = { ...p.contact, ...b.contact };
  } else throw new Error("Unknown action");
  await saveProfile(p);
  await rescoreAll();
  return ok(p);
});
