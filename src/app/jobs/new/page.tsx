import { ManualJobForm } from "./form";
import { PageHeader } from "@/components/common";

export default function NewJob() {
  return (
    <div className="max-w-3xl space-y-4">
      <PageHeader
        back={{ href: "/jobs", label: "Jobs" }}
        title="Add a job"
        description="Paste a job URL to extract it (public Greenhouse, Lever and Ashby APIs, or the page’s structured data where robots.txt allows), or paste the full description yourself. You can edit everything before saving."
      />
      <ManualJobForm />
    </div>
  );
}
