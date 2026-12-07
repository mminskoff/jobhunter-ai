import fs from "node:fs";
import path from "node:path";
import { parseResumeText } from "@/lib/profile/parse";

export const fixture = (name: string) => JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", name), "utf8"));
export const resumeProfile = () => parseResumeText(fixture("resume-pages.json"), "Michael_Minskoff_2026.pdf");
