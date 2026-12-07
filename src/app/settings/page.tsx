import { getSettings, llmConfigured } from "@/lib/settings";
import { llmModel } from "@/lib/tailor/llm";
import { SettingsForm } from "./form";

export const dynamic = "force-dynamic";

export default async function Settings() {
  const s = await getSettings();
  return (
    <div className="max-w-4xl space-y-4">
      <h1>Settings</h1>
      <section className="rounded-xl border bg-card text-card-foreground shadow-sm p-4 text-sm space-y-2">
        <h2>LLM (optional)</h2>
        <p>Status: {llmConfigured() ? <b className="text-emerald-700">ANTHROPIC_API_KEY found · model {llmModel()}</b> : <b>Not configured — deterministic mode</b>}</p>
        <p className="text-zinc-600">To enable LLM rewriting and semantic claim checks, add <code>ANTHROPIC_API_KEY=…</code> to <code>.env</code> in the project folder and restart the app. Optional: <code>LLM_MODEL</code> (default <code>claude-opus-5-5</code>). Without a key the app still scores jobs and drafts resumes by selecting and reordering verified bullets.</p>
      </section>
      <SettingsForm initial={s} />
    </div>
  );
}
