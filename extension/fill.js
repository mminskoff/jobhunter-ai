/* JobHunter form filler. Built from src/lib/apps/fill-dom.ts by `npm run build:extension`; don't edit by hand. */
"use strict";
(() => {
  // src/lib/apps/fill-dom.ts
  var NOT_MINE = /(company|employer|organi[sz]ation|school|university|reference|\breferr|emergency|recruiter|manager|hiring|preferred|pronoun|nick)/;
  var RULES = [
    { key: "fullName", match: /first (and|&) last name|full (legal )?name|legal name/, not: NOT_MINE },
    { key: "firstName", match: /(first|given|fore)[ _-]?name|\bfname\b/, not: NOT_MINE },
    { key: "lastName", match: /(last|family|sur)[ _-]?name|\blname\b/, not: NOT_MINE },
    { key: "fullName", match: /^(\* ?)?(full |legal |your )?name\b|\bfull[ _-]?name\b|^name\b|\bname\s*\*?$/, not: NOT_MINE },
    { key: "email", match: /e-?mail/, not: /(confirm|re-?enter|\breferr|reference|manager)/ },
    { key: "phone", match: /phone|mobile|\btel\b|telephone/, not: /(reference|emergency|\breferr)/ },
    { key: "linkedin", match: /linked ?in/ },
    { key: "github", match: /git ?hub/ },
    { key: "website", match: /portfolio|personal (web)?site|website|\bblog\b|other (url|link|website)|urls\[(portfolio|other)\]/, not: /(company|linked ?in|git ?hub|twitter|\bx\.com|password)/ },
    { key: "location", match: /^(\* ?)?(current )?(location|city)\b|where are you (located|based)|current location|city,? state/, not: /(relocat|willing|office|preferred|which of our)/ },
    { key: "currentCompany", match: /current (company|employer)|(current or )?most recent (company|employer)|^(\* ?)?company\b|\borg\b|organi[sz]ation/, not: /(previous|past|reference|why|desired|school)/ }
  ];
  var SENSITIVE = /(authori[sz]|sponsor|visa|citizen|clearance|salary|compensation|\bpay\b|gender|race|ethnic|veteran|disab|hispanic|sexual|orientation|\bage\b|birth|ssn|social security|criminal|conviction|consent|agree|acknowledg|certif|signature|how did you hear|\breferr)/;
  function selfIdKind(d) {
    if (/sexual|orientation|transgender|pronoun/.test(d)) return null;
    if (/veteran/.test(d)) return "veteran";
    if (/disab/.test(d)) return "disability";
    if (/\brace\b|ethnic/.test(d)) return "race";
    if (/hispanic|latin[oax]/.test(d)) return "hispanic";
    if (/\bgender\b|\bsex\b/.test(d)) return "gender";
    return null;
  }
  var DECLINE = /decline|prefer not|don.?t (wish|want)|do not (wish|want)|not (wish|want) to|choose not|rather not|not to (answer|disclose|say|self)/;
  var ANSWERS = {
    gender: { male: /^(male|man)\b/, female: /^(female|woman)\b/, nonbinary: /non-?binary/, decline: DECLINE },
    race: {
      white: /^white\b/,
      black: /^black\b/,
      asian: /^asian\b/,
      hispanic: /^hispanic|^latin/,
      native: /american indian|alaska/,
      pacific: /hawaiian|pacific/,
      two: /two or more/,
      decline: DECLINE
    },
    hispanic: { no: /^no\b|not hispanic/, yes: /^yes\b/, decline: DECLINE },
    veteran: { not: /\bnot a (protected )?veteran|i am not\b|^no\b/, protected: /^i identify as|^yes\b|protected veteran$/, decline: DECLINE },
    disability: { no: /^no\b|do(n.?t| not) have a disability/, yes: /^yes\b/, decline: DECLINE }
  };
  function pickOption(kind, answer, options) {
    const re = ANSWERS[kind][answer];
    if (!re) return -1;
    const norm = options.map((o) => o.replace(/\s+/g, " ").trim().toLowerCase());
    return norm.findIndex((o) => answer === "decline" ? re.test(o) : re.test(o) && !DECLINE.test(o));
  }
  function valueFor(a, key) {
    if (key === "fullName") return `${a.firstName} ${a.lastName}`.trim();
    const v = a[key];
    return v && String(v).trim() ? String(v).trim() : void 0;
  }
  function classifyField(f) {
    const d = f.descriptor;
    if (f.type === "file") {
      if (/cover/.test(d)) return "coverLetter";
      if (/resume|résumé|\bcv\b|curriculum/.test(d) || !d) return "resume";
      return null;
    }
    if (f.tag === "select" || ["checkbox", "radio"].includes(f.type)) {
      const k = selfIdKind(d);
      if (k) return `self:${k}`;
      return SENSITIVE.test(d) ? "sensitive" : null;
    }
    if (SENSITIVE.test(d)) return "sensitive";
    if (f.type === "email") return /confirm|re-?enter/.test(d) ? null : "email";
    if (f.type === "tel") return "phone";
    for (const r of RULES) if (r.match.test(d) && !(r.not && r.not.test(d))) return r.key;
    return null;
  }
  var clean = (s) => (s ?? "").replace(/\s+/g, " ").trim();
  function labelFor(el, doc) {
    const parts = [];
    const labels = el.labels;
    if (labels) for (const l of Array.from(labels)) parts.push(clean(l.textContent));
    const lb = el.getAttribute("aria-labelledby");
    if (lb) for (const id of lb.split(/\s+/)) parts.push(clean(doc.getElementById(id)?.textContent));
    if (el.getAttribute("aria-label")) parts.push(clean(el.getAttribute("aria-label")));
    if (!parts.filter(Boolean).length) {
      let p = el.parentElement;
      for (let i = 0; i < 4 && p; i++, p = p.parentElement) {
        const l = p.querySelector("label, legend, [class*='label' i]");
        if (l && !l.contains(el)) {
          parts.push(clean(l.textContent));
          break;
        }
      }
    }
    const uniq = [];
    for (const p of parts.filter(Boolean)) if (!uniq.some((u) => u === p || u.replace(/\s*[*✱]\s*$/, "") === p.replace(/\s*[*✱]\s*$/, ""))) uniq.push(p);
    return uniq.join(" ").slice(0, 160);
  }
  function questionFor(el) {
    let p = el.parentElement;
    for (let i = 0; i < 7 && p; i++, p = p.parentElement) {
      const q = p.querySelector("legend, [class*='question' i][class*='title' i], [class*='label' i]:not(label):not(input):not(span)");
      if (q && !q.contains(el)) return clean(q.textContent);
    }
    return "";
  }
  function scanFields(doc) {
    const out = [];
    for (const el of Array.from(doc.querySelectorAll("input, textarea, select"))) {
      if (el.closest("#jobhunter-banner")) continue;
      if (/captcha|recaptcha|hcaptcha|turnstile/i.test(`${el.getAttribute("name") ?? ""} ${el.id} ${el.className}`)) continue;
      const type = (el.getAttribute("type") || (el.tagName === "TEXTAREA" ? "textarea" : el.tagName === "SELECT" ? "select" : "text")).toLowerCase();
      if (["hidden", "submit", "button", "image", "reset", "search", "password"].includes(type)) continue;
      const isChoice = type === "radio" || type === "checkbox";
      let groupLabel = "";
      if (isChoice) {
        const fs = el.closest("fieldset");
        const rg = el.closest("[role='radiogroup'], [role='group']");
        const rgBy = rg?.getAttribute("aria-labelledby");
        groupLabel = clean(fs?.querySelector("legend")?.textContent) || clean(rg?.getAttribute("aria-label")) || clean(rgBy ? doc.getElementById(rgBy)?.textContent : "") || questionFor(el);
      }
      const own = labelFor(el, doc);
      const label = groupLabel || own;
      const descriptor = [groupLabel, own, el.getAttribute("name"), el.id, el.getAttribute("placeholder"), el.getAttribute("autocomplete")].map((x) => clean(x).toLowerCase()).filter(Boolean).join(" | ");
      const r = el.getBoundingClientRect();
      const style = doc.defaultView?.getComputedStyle(el);
      const visible = type === "file" || r.width > 0 && r.height > 0 && style?.visibility !== "hidden" && style?.display !== "none";
      const required = el.required || el.getAttribute("aria-required") === "true" || /\*\s*$|✱\s*$/.test(label);
      const name = el.getAttribute("name");
      const filled = type === "radio" && name ? Boolean(doc.querySelector(`input[type="radio"][name="${CSS.escape(name)}"]:checked`)) : isChoice ? el.checked : type === "file" ? Boolean(el.files?.length) : Boolean(el.value?.trim());
      const option = isChoice ? own || clean(el.getAttribute("value")) : void 0;
      out.push({ el, info: { tag: el.tagName.toLowerCase(), type, descriptor, label: label || clean(name) || el.id || type, required, filled, visible, option } });
    }
    return out;
  }
  function formScore(doc) {
    let score = 0;
    for (const { info } of scanFields(doc)) {
      const k = classifyField(info);
      if (k === "resume") score += 3;
      else if (k && k !== "sensitive" && k !== "coverLetter" && !isSelfId(k) && info.visible) score += 1;
    }
    return score;
  }
  function setValue(el, value) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.dispatchEvent(new Event("blur", { bubbles: true }));
  }
  function attachFile(el, file) {
    const dt = new DataTransfer();
    dt.items.add(file);
    el.files = dt.files;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function base64ToFile(b64, filename) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new File([bytes], filename, { type: "application/pdf" });
  }
  var mark = (el) => {
    el.style.outline = "2px solid #16a34a";
    el.style.outlineOffset = "1px";
  };
  var isSelfId = (k) => typeof k === "string" && k.startsWith("self:");
  function chooseSelect(el, index) {
    Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value")?.set?.call(el, el.options[index].value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }
  function fillApplication(doc, data) {
    const report = { url: doc.location?.href ?? "", filled: [], resumeAttached: null, needsYou: [], skipped: [], warnings: [] };
    const fields = scanFields(doc);
    if (!fields.length) report.warnings.push("No form fields found on this page. You may need to click the site's Apply button first, then press Fill again.");
    const used = /* @__PURE__ */ new Set();
    const done = /* @__PURE__ */ new Set();
    let resumeDone = false;
    for (const { el, info } of fields) {
      const kind = classifyField(info);
      if (kind === "sensitive") {
        if (!report.skipped.includes(info.label)) report.skipped.push(info.label);
        continue;
      }
      if (isSelfId(kind)) {
        const sk = kind.slice(5);
        const answer = data.applicant.selfId?.[sk];
        const leave = () => {
          if (!report.skipped.includes(info.label)) report.skipped.push(info.label);
        };
        if (done.has(el)) continue;
        if (!answer) {
          leave();
          continue;
        }
        if (info.tag === "select") {
          const sel = el;
          if (sel.selectedIndex > 0 && sel.value) continue;
          const i2 = pickOption(sk, answer, Array.from(sel.options).map((o) => o.textContent ?? ""));
          if (i2 < 0) {
            leave();
            continue;
          }
          chooseSelect(sel, i2);
          mark(el);
          done.add(el);
          report.filled.push({ field: sk, label: info.label });
          continue;
        }
        const group = fields.filter((f) => f.info.type === info.type && f.info.label === info.label && classifyField(f.info) === kind);
        group.forEach((f) => done.add(f.el));
        if (group.some((f) => f.el.checked)) continue;
        const i = pickOption(sk, answer, group.map((f) => f.info.option ?? ""));
        if (i < 0) {
          leave();
          continue;
        }
        const input = group[i].el;
        input.click();
        if (!input.checked) {
          input.checked = true;
          input.dispatchEvent(new Event("change", { bubbles: true }));
        }
        mark(input.parentElement ?? input);
        report.filled.push({ field: sk, label: info.label });
        continue;
      }
      if (kind === "coverLetter") continue;
      if (kind === "resume") {
        if (resumeDone || info.filled) continue;
        resumeDone = true;
        if (!data.resume) {
          report.warnings.push("No approved resume for this job yet, so nothing was attached. Approve and export it in JobHunter, then press Fill again.");
          continue;
        }
        try {
          attachFile(el, base64ToFile(data.resume.base64, data.resume.filename));
          report.resumeAttached = data.resume.filename;
          done.add(el);
        } catch {
          report.warnings.push(`This site didn't accept an attached file. Upload ${data.resume.filename} yourself (it's in your Downloads after \u201CDownload PDF\u201D).`);
        }
        continue;
      }
      if (!kind || info.filled || !info.visible) continue;
      if (used.has(kind)) continue;
      const value = valueFor(data.applicant, kind);
      if (!value) continue;
      setValue(el, value);
      mark(el);
      used.add(kind);
      report.filled.push({ field: kind, label: info.label });
      done.add(el);
    }
    const norm = (l) => l.replace(/\s*[*✱]\s*/g, " ").replace(/\s+/g, " ").trim();
    const seen = /* @__PURE__ */ new Set();
    report.needsYou = scanFields(doc).filter(({ el, info }) => info.required && !info.filled && !done.has(el) && (info.visible || ["file", "radio", "checkbox"].includes(info.type))).filter(({ info }) => !(info.type === "file" && report.resumeAttached && classifyField(info) === "resume")).map(({ info }) => norm(info.label)).filter((l) => l && !seen.has(l) && (seen.add(l), true));
    return report;
  }
  function showBanner(doc, r, job, onMarkApplied) {
    doc.getElementById("jobhunter-banner")?.remove();
    const b = doc.createElement("div");
    b.id = "jobhunter-banner";
    b.setAttribute("role", "status");
    Object.assign(b.style, {
      position: "fixed",
      right: "16px",
      bottom: "16px",
      zIndex: "2147483647",
      width: "340px",
      maxHeight: "70vh",
      overflow: "auto",
      background: "#fff",
      color: "#1f1e1d",
      border: "1px solid #e8e5da",
      borderRadius: "12px",
      boxShadow: "0 8px 30px rgba(0,0,0,.18)",
      font: "13px/1.45 -apple-system, system-ui, sans-serif",
      padding: "14px 16px"
    });
    const el = (tag, text, style = {}) => {
      const n = doc.createElement(tag);
      n.textContent = text;
      Object.assign(n.style, style);
      return n;
    };
    const x = el("button", "\xD7", { position: "absolute", right: "10px", top: "6px", background: "none", border: "0", fontSize: "20px", cursor: "pointer", color: "#6b6b72" });
    x.setAttribute("aria-label", "Close");
    x.onclick = () => b.remove();
    b.appendChild(x);
    b.appendChild(el("div", "JobHunter", { fontWeight: "700", color: "#6e56cf", marginBottom: "2px" }));
    if (job) b.appendChild(el("div", `${job.title} \xB7 ${job.company}`, { color: "#6b6b72", fontSize: "12px", marginBottom: "8px" }));
    else b.appendChild(el("div", "This page isn't one of your saved jobs, so only your contact details were filled.", { color: "#92400e", fontSize: "12px", marginBottom: "8px" }));
    const line = (ok, text) => b.appendChild(el("div", `${ok ? "\u2713" : "!"}  ${text}`, { color: ok ? "#15803d" : "#b45309", margin: "2px 0" }));
    line(r.filled.length > 0, r.filled.length ? `Filled ${r.filled.length} field${r.filled.length === 1 ? "" : "s"} (green outline)` : "No contact fields found to fill");
    if (r.resumeAttached) line(true, `Attached ${r.resumeAttached}`);
    for (const w of r.warnings) line(false, w);
    if (r.needsYou.length) {
      b.appendChild(el("div", `Still for you (${r.needsYou.length}):`, { fontWeight: "600", marginTop: "8px" }));
      const ul = el("ul", "", { margin: "4px 0 0", paddingLeft: "18px" });
      for (const q of r.needsYou.slice(0, 12)) ul.appendChild(el("li", q));
      b.appendChild(ul);
    }
    b.appendChild(el("div", "Check everything, then press the site's Submit button yourself. JobHunter never submits.", { marginTop: "10px", color: "#3f3f46" }));
    if (job && onMarkApplied) {
      const btn = el("button", "I submitted it: mark as Applied", {
        marginTop: "10px",
        width: "100%",
        padding: "8px 10px",
        borderRadius: "8px",
        border: "0",
        background: "#6e56cf",
        color: "#fff",
        fontWeight: "600",
        cursor: "pointer"
      });
      btn.onclick = async () => {
        btn.disabled = true;
        btn.textContent = "Saving\u2026";
        try {
          btn.textContent = await onMarkApplied();
        } catch (e) {
          btn.disabled = false;
          btn.textContent = `Couldn't save: ${e.message}. Try again`;
        }
      };
      b.appendChild(btn);
    }
    const framed = doc.defaultView !== doc.defaultView?.top;
    if (framed) Object.assign(b.style, { position: "absolute", top: "8px", bottom: "auto", right: "8px" });
    doc.body.appendChild(b);
    if (framed) b.scrollIntoView({ block: "nearest" });
  }

  // src/lib/apps/fill-entry.ts
  var chromeApi = globalThis.chrome;
  function markApplied(jobId) {
    return new Promise((resolve, reject) => {
      if (!chromeApi?.runtime) return reject(new Error("the JobHunter extension isn't available"));
      chromeApi.runtime.sendMessage({ type: "markApplied", jobId }, (r) => r?.ok ? resolve("Marked as Applied in JobHunter \u2713") : reject(new Error(r?.error || "no answer from JobHunter")));
    });
  }
  globalThis.__jobhunterScan = () => formScore(document);
  globalThis.__jobhunterFill = (data, onMarkApplied) => {
    const report = fillApplication(document, data);
    showBanner(document, report, data.job, data.job ? onMarkApplied ?? (() => markApplied(data.job.id)) : void 0);
    return report;
  };
})();
