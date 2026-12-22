/*
 * JobHunter Fill. Runs only when you click its toolbar button:
 * 1. asks your local JobHunter app (http://localhost:3000) which saved job this page is, plus your
 *    contact details and that job's approved resume PDF,
 * 2. fills the form on this page and attaches the PDF. It never clicks Submit.
 * Nothing is sent anywhere except your own app on this computer.
 */
const DEFAULT_APP = "http://localhost:3000";
const appUrl = async () => (await chrome.storage.local.get("appUrl")).appUrl || DEFAULT_APP;

async function notify(tabId, message) {
  await chrome.scripting.executeScript({ target: { tabId }, func: (m) => alert(m), args: [message] });
}

chrome.action.onClicked.addListener(async (tab) => {
  if (!tab.id || !/^https?:/.test(tab.url || "")) return;
  const base = await appUrl();
  let data;
  try {
    const r = await fetch(`${base}/api/fill?url=${encodeURIComponent(tab.url)}`);
    data = await r.json();
    if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
  } catch (e) {
    await notify(tab.id, `Sprung Back: couldn't reach your app at ${base}. Is it running? (${e.message})`);
    return;
  }
  // Company career pages often embed the form in a Greenhouse/Lever/Ashby frame. Look in every frame we
  // may access, then fill only the one that most looks like an application (never a newsletter box).
  let target = { tabId: tab.id, allFrames: true };
  try {
    await chrome.scripting.executeScript({ target, files: ["fill.js"] });
  } catch {
    target = { tabId: tab.id, frameIds: [0] };
    await chrome.scripting.executeScript({ target, files: ["fill.js"] });
  }
  const scores = await chrome.scripting.executeScript({ target, func: () => globalThis.__jobhunterScan() });
  const best = scores.filter((s) => typeof s.result === "number").sort((a, b) => b.result - a.result)[0];
  const frameId = best && best.result > 0 ? best.frameId : 0;
  const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id, frameIds: [frameId] }, func: (d) => globalThis.__jobhunterFill(d), args: [data] });
  if (data.job && res?.result) {
    fetch(`${base}/api/fill`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ jobId: data.job.id, report: res.result }) }).catch(() => {});
  }
});

// "I submitted it: mark as Applied" in the on-page panel.
chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg?.type !== "markApplied") return;
  appUrl()
    .then((base) => fetch(`${base}/api/applications/${encodeURIComponent(msg.jobId)}`, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "Applied", note: "Marked from the application page after submitting" }),
    }))
    .then((r) => reply({ ok: r.ok, error: r.ok ? undefined : `HTTP ${r.status}` }))
    .catch((e) => reply({ ok: false, error: e.message }));
  return true;
});
