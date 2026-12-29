import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Practice } from "@/app/jobs/[id]/practice/practice";
import { PageHeader } from "@/components/common";
import { skillById, skillQuestions } from "@/lib/learn/skills";
import { previewOn } from "@/lib/preview";
import { getSettings, llmConfigured } from "@/lib/settings";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Practice · Sprung Back" };

/** Three questions on a skill they're learning. */
export default async function SkillPracticePage({ params }: { params: Promise<{ skill: string }> }) {
  const skill = skillById((await params).skill);
  if (!previewOn() || !skill) notFound();
  const settings = await getSettings();
  return (
    <div className="space-y-2">
      <PageHeader back={{ href: "/learn", label: "Learn" }} title={`Practice ${skill.name}`} description="Still learning it? Say so. An honest answer about what’s new to you is a good answer." />
      <Practice skillId={skill.id} title="" company={skill.name} mix={skillQuestions(skill)} pool={[]} ai={llmConfigured() && !settings.budget.paused.practice} />
    </div>
  );
}
