import { describe, expect, it } from "vitest";
import { upsertJob } from "@/lib/jobs/store";
import { matchJobForUrl } from "@/lib/apps/apply";
import type { NormalizedJob } from "@/lib/types";

const base: Omit<NormalizedJob, "atsProvider" | "providerJobId" | "sourceUrl" | "companyName"> = {
  title: "Senior Product Designer", description: "Design systems work. ".repeat(10),
  responsibilities: [], requirements: [], preferred: [], remoteType: "remote", location: "Remote - US",
};

describe("matching an application page to a saved job (for the Fill extension)", () => {
  it("finds Lever, Ashby and Greenhouse jobs from their application-form URLs", async () => {
    await upsertJob({ ...base, companyName: "FillLever", atsProvider: "lever", providerJobId: "1a935143-e857-480c-bc5a-ad625d75aaaa", sourceUrl: "https://jobs.lever.co/filllever/1a935143-e857-480c-bc5a-ad625d75aaaa" });
    await upsertJob({ ...base, companyName: "FillAshby", atsProvider: "ashby", providerJobId: "00f6bb59-1f15-4429-906d-809ad100bbbb", sourceUrl: "https://jobs.ashbyhq.com/fillashby/00f6bb59-1f15-4429-906d-809ad100bbbb" });
    await upsertJob({ ...base, companyName: "FillGreen", atsProvider: "greenhouse", providerJobId: "4484248777", sourceUrl: "https://fillgreen.com/careers?gh_jid=4484248777" });

    expect((await matchJobForUrl("https://jobs.lever.co/filllever/1a935143-e857-480c-bc5a-ad625d75aaaa/apply"))?.companyName).toBe("FillLever");
    expect((await matchJobForUrl("https://jobs.ashbyhq.com/fillashby/00f6bb59-1f15-4429-906d-809ad100bbbb/application?utm=x"))?.companyName).toBe("FillAshby");
    expect((await matchJobForUrl("https://job-boards.greenhouse.io/fillgreen/jobs/4484248777"))?.companyName).toBe("FillGreen");
    expect((await matchJobForUrl("https://fillgreen.com/careers?gh_jid=4484248777"))?.companyName).toBe("FillGreen");
  });

  it("finds an Apple job from its multi-step application form", async () => {
    await upsertJob({ ...base, companyName: "FillApple", atsProvider: "apple", providerJobId: "209900111", sourceUrl: "https://jobs.apple.com/en-us/details/PIPE-209900111/lead-designer" });
    expect((await matchJobForUrl("https://jobs.apple.com/app/en-us/apply/209900111-2459?stepName=resumeParsedinfo"))?.companyName).toBe("FillApple");
  });

  it("finds a Workday job from any step of its application flow", async () => {
    await upsertJob({ ...base, companyName: "FillWorkday", atsProvider: "workday", providerJobId: "fillwd:JR4321", sourceUrl: "https://fillwd.wd5.myworkdayjobs.com/en-US/Careers/job/Brooklyn-NY/Staff-Product-Designer--Design-Systems_JR4321" });
    expect((await matchJobForUrl("https://fillwd.wd5.myworkdayjobs.com/en-US/Careers/job/Brooklyn-NY/Staff-Product-Designer--Design-Systems_JR4321/apply/applyManually"))?.companyName).toBe("FillWorkday");
    expect(await matchJobForUrl("https://otherco.wd5.myworkdayjobs.com/en-US/Careers/job/NY/Designer_JR4321/apply")).toBeNull(); // same req id, other company
  });

  it("returns nothing for pages that aren't saved jobs, or bad URLs", async () => {
    expect(await matchJobForUrl("https://example.com/some/other/page")).toBeNull();
    expect(await matchJobForUrl("not a url")).toBeNull();
  });
});
