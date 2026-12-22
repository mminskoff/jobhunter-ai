/* Entry for extension/fill.js (built by scripts/build-extension.ts). Runs in the application page. */
import { fillApplication, fillWorkday, formScore, isWorkday, showBanner, type FillData, type FillReport } from "./fill-dom";

type Chrome = { runtime?: { sendMessage: (m: unknown, cb: (r: { ok: boolean; error?: string } | undefined) => void) => void } };
const chromeApi = (globalThis as unknown as { chrome?: Chrome }).chrome;

function markApplied(jobId: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!chromeApi?.runtime) return reject(new Error("the Sprung Back extension isn't available"));
    chromeApi.runtime.sendMessage({ type: "markApplied", jobId }, (r) => (r?.ok ? resolve("Marked as Applied in Sprung Back ✓") : reject(new Error(r?.error || "no answer from Sprung Back"))));
  });
}

(globalThis as unknown as { __jobhunterScan: unknown }).__jobhunterScan = (): number => formScore(document);

(globalThis as unknown as { __jobhunterFill: unknown }).__jobhunterFill = async (data: FillData, onMarkApplied?: () => Promise<string>): Promise<FillReport> => {
  const report = fillApplication(document, data);
  if (isWorkday(document)) await fillWorkday(document, data, report);
  showBanner(document, report, data.job, data.job ? onMarkApplied ?? (() => markApplied(data.job!.id)) : undefined);
  return report;
};
