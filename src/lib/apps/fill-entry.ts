/* Entry for extension/fill.js (built by scripts/build-extension.ts). Runs in the application page. */
import { fillApplication, formScore, showBanner, type FillData, type FillReport } from "./fill-dom";

type Chrome = { runtime?: { sendMessage: (m: unknown, cb: (r: { ok: boolean; error?: string } | undefined) => void) => void } };
const chromeApi = (globalThis as unknown as { chrome?: Chrome }).chrome;

function markApplied(jobId: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!chromeApi?.runtime) return reject(new Error("the JobHunter extension isn't available"));
    chromeApi.runtime.sendMessage({ type: "markApplied", jobId }, (r) => (r?.ok ? resolve("Marked as Applied in JobHunter ✓") : reject(new Error(r?.error || "no answer from JobHunter"))));
  });
}

(globalThis as unknown as { __jobhunterScan: unknown }).__jobhunterScan = (): number => formScore(document);

(globalThis as unknown as { __jobhunterFill: unknown }).__jobhunterFill = (data: FillData, onMarkApplied?: () => Promise<string>): FillReport => {
  const report = fillApplication(document, data);
  showBanner(document, report, data.job, data.job ? onMarkApplied ?? (() => markApplied(data.job!.id)) : undefined);
  return report;
};
