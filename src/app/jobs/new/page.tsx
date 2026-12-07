import { ManualJobForm } from "./form";

export default function NewJob() {
  return (
    <div className="max-w-3xl space-y-4">
      <div>
        <h1>Add a job</h1>
        <p className="text-sm text-zinc-500">Paste a job URL to extract it (public Greenhouse/Lever/Ashby APIs, or the page’s structured data where robots.txt allows), or paste the full description yourself. You can edit everything before saving.</p>
      </div>
      <ManualJobForm />
    </div>
  );
}
