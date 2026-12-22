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
    { key: "address", match: /address ?line ?1|addressline1|street address|^(\* ?)?(mailing |home )?address\b/, not: /(e-?mail|web|\bip\b|line ?2|company|employer|school)/ },
    { key: "postalCode", match: /postal|\bzip\b|zip ?code/ },
    { key: "city", match: /^(\* ?)?city\b(?!,? ?\/? ?state)|address--city|addresssection_city/, not: /(relocat|willing|office|preferred|which of our)/ },
    { key: "state", match: /^(\* ?)?(state|province)\b(?! of)/, not: /(statement|united states)/ },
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
    if (kind === "veteran" && answer === "not") {
      const exact = norm.findIndex((o) => /not a protected veteran/.test(o) && !DECLINE.test(o));
      if (exact >= 0) return exact;
    }
    return norm.findIndex((o) => answer === "decline" ? re.test(o) : re.test(o) && !DECLINE.test(o));
  }
  function valueFor(a, key) {
    if (key === "fullName") return `${a.firstName} ${a.lastName}`.trim();
    if (key === "city") return a.location?.split(",")[0]?.trim() || void 0;
    if (key === "state") return a.location?.split(",")[1]?.trim() || void 0;
    const v = a[key];
    return v && String(v).trim() ? String(v).trim() : void 0;
  }
  function classifyField(f) {
    const d = f.descriptor;
    if (f.type === "file") {
      if (/cover/.test(d)) return "coverLetter";
      if (/resume|résumé|\bcv\b|curriculum|file-upload-input-ref/.test(d) || !d) return "resume";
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
      const descriptor = [groupLabel, own, el.getAttribute("name"), el.id, el.getAttribute("placeholder"), el.getAttribute("autocomplete"), el.getAttribute("data-automation-id")].map((x) => clean(x).toLowerCase()).filter(Boolean).join(" | ");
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
  var JOB_TITLE = /\bjob ?title\b|jobtitle/;
  var COMPANY = /compan/;
  function experienceBlocks(doc) {
    const fields = scanFields(doc);
    const out = [];
    for (const t of fields.filter((f) => f.info.tag === "input" && JOB_TITLE.test(f.info.descriptor))) {
      let block = null;
      for (let p = t.el.parentElement, i = 0; p && i < 8; p = p.parentElement, i++) {
        if (fields.some((f) => f.el !== t.el && p.contains(f.el) && COMPANY.test(f.info.descriptor))) {
          block = p;
          break;
        }
      }
      if (!block) continue;
      const inBlock = fields.filter((f) => block.contains(f.el));
      out.push({
        block,
        title: t.el,
        company: inBlock.find((f) => f.info.tag === "input" && COMPANY.test(f.info.descriptor))?.el,
        description: inBlock.find((f) => f.info.tag === "textarea")?.el
      });
    }
    return out;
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
    const blocks = experienceBlocks(doc).map((b) => b.block);
    for (const { el, info } of fields) {
      if (blocks.some((b) => b.contains(el))) continue;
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
          report.warnings.push("No approved resume for this job yet, so nothing was attached. Approve and export it in Sprung Back, then press Fill again.");
          continue;
        }
        if ((doc.body?.textContent ?? "").includes(data.resume.filename)) continue;
        try {
          attachFile(el, base64ToFile(data.resume.base64, data.resume.filename));
          report.resumeAttached = data.resume.filename;
          report.resumeKind = data.resume.kind;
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
  var US_STATES = {
    AL: "Alabama",
    AK: "Alaska",
    AZ: "Arizona",
    AR: "Arkansas",
    CA: "California",
    CO: "Colorado",
    CT: "Connecticut",
    DE: "Delaware",
    DC: "District of Columbia",
    FL: "Florida",
    GA: "Georgia",
    HI: "Hawaii",
    ID: "Idaho",
    IL: "Illinois",
    IN: "Indiana",
    IA: "Iowa",
    KS: "Kansas",
    KY: "Kentucky",
    LA: "Louisiana",
    ME: "Maine",
    MD: "Maryland",
    MA: "Massachusetts",
    MI: "Michigan",
    MN: "Minnesota",
    MS: "Mississippi",
    MO: "Missouri",
    MT: "Montana",
    NE: "Nebraska",
    NV: "Nevada",
    NH: "New Hampshire",
    NJ: "New Jersey",
    NM: "New Mexico",
    NY: "New York",
    NC: "North Carolina",
    ND: "North Dakota",
    OH: "Ohio",
    OK: "Oklahoma",
    OR: "Oregon",
    PA: "Pennsylvania",
    RI: "Rhode Island",
    SC: "South Carolina",
    SD: "South Dakota",
    TN: "Tennessee",
    TX: "Texas",
    UT: "Utah",
    VT: "Vermont",
    VA: "Virginia",
    WA: "Washington",
    WV: "West Virginia",
    WI: "Wisconsin",
    WY: "Wyoming"
  };
  function usState(location) {
    const part = location?.split(",")[1]?.trim();
    if (!part) return null;
    const up = part.toUpperCase();
    if (US_STATES[up]) return { abbr: up, name: US_STATES[up] };
    const hit = Object.entries(US_STATES).find(([, n]) => n.toLowerCase() === part.toLowerCase());
    return hit ? { abbr: hit[0], name: hit[1] } : null;
  }
  function isWorkday(doc) {
    return /(^|\.)myworkday(jobs|site)?\.com$/i.test(doc.location?.hostname ?? "") || Boolean(doc.querySelector('[data-automation-id="applyFlowPage"], [data-automation-id^="legalNameSection"], [data-automation-id="file-upload-input-ref"]'));
  }
  var sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  async function waitFor(fn, ms = 2500) {
    const end = Date.now() + ms;
    for (; ; ) {
      const v = fn();
      if (v) return v;
      if (Date.now() > end) return null;
      await sleep(50);
    }
  }
  var shown = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  var openOptions = (doc) => Array.from(doc.querySelectorAll('[role="listbox"] [role="option"]')).filter(shown);
  function press(el) {
    const view = el.ownerDocument.defaultView;
    for (const t of ["pointerdown", "mousedown", "pointerup", "mouseup"]) el.dispatchEvent(new MouseEvent(t, { bubbles: true, cancelable: true, view }));
    el.click();
  }
  async function closeListbox(doc, btn) {
    (doc.activeElement ?? btn).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }));
    if (!await waitFor(() => !openOptions(doc).length, 800)) press(btn);
    await waitFor(() => !openOptions(doc).length, 800);
  }
  async function chooseListbox(doc, btn, pick) {
    if (openOptions(doc).length) await closeListbox(doc, btn);
    press(btn);
    const opts = await waitFor(() => {
      const o = openOptions(doc);
      return o.length ? o : null;
    });
    if (!opts) return null;
    const texts = opts.map((o) => clean(o.textContent));
    const i = pick(texts);
    if (i < 0) {
      await closeListbox(doc, btn);
      return null;
    }
    press(opts[i]);
    await waitFor(() => !openOptions(doc).length, 1500);
    return texts[i];
  }
  function addExperienceButton(doc) {
    const isAdd = (b) => /^add( another)?$/i.test(clean(b.textContent)) || /add.*work experience/i.test(b.getAttribute("aria-label") ?? "");
    const heads = Array.from(doc.querySelectorAll("h2, h3, h4, legend, [role='heading']")).filter((h) => /^work experience\b/i.test(clean(h.textContent)));
    for (const h of heads) {
      for (let p = h.parentElement, i = 0; p && i < 6; p = p.parentElement, i++) {
        const b = Array.from(p.querySelectorAll("button")).find((x) => isAdd(x) && !x.closest("#jobhunter-banner"));
        if (b) return b;
      }
    }
    return null;
  }
  async function fillExperience(doc, entries, report) {
    if (!entries.length) return;
    const low = (s) => s.toLowerCase().replace(/\s+/g, " ").trim();
    const sameJob = (b, e) => {
      const t = low(b.title.value), c = low(b.company?.value ?? ""), ec = low(e.company);
      return t === low(e.title) && (!c || c.includes(ec.split(" \u2013 ")[0]) || ec.includes(c));
    };
    let blocks = experienceBlocks(doc);
    if (!blocks.length && !addExperienceButton(doc)) return;
    const todo = entries.filter((e) => !blocks.some((b) => sameJob(b, e))).slice(0, 12);
    let added = 0;
    for (const e of todo) {
      let target = blocks.find((b) => !b.title.value.trim() && !b.company?.value.trim());
      if (!target) {
        const add = addExperienceButton(doc);
        if (!add) break;
        const before = blocks.length;
        press(add);
        const grown = await waitFor(() => {
          const now = experienceBlocks(doc);
          return now.length > before ? now : null;
        });
        if (!grown) break;
        blocks = grown;
        target = blocks.find((b) => !b.title.value.trim() && !b.company?.value.trim());
        if (!target) break;
      }
      setValue(target.title, e.title);
      mark(target.title);
      if (target.company && !target.company.value.trim()) {
        setValue(target.company, e.company);
        mark(target.company);
      }
      if (target.description && !target.description.value.trim()) {
        setValue(target.description, e.description);
        mark(target.description);
      }
      report.filled.push({ field: "experience", label: `${e.title} \xB7 ${e.company}` });
      added++;
    }
    const lab = (l) => l.replace(/\s*[*✱]\s*/g, " ").replace(/\s+/g, " ").trim();
    const empty = scanFields(doc).filter((f) => f.info.required && !f.info.filled);
    const stillEmpty = new Set(empty.map((f) => lab(f.info.label)));
    report.needsYou = report.needsYou.filter((l) => stillEmpty.has(l) || !/job title|company|description/i.test(l));
    const inBlocks = experienceBlocks(doc).map((b) => b.block);
    for (const f of empty) {
      const l = lab(f.info.label);
      if (l && inBlocks.some((b) => b.contains(f.el)) && !report.needsYou.includes(l)) report.needsYou.push(l);
    }
    if (added < todo.length) report.warnings.push(`Added ${added} of ${todo.length} jobs from your resume. Add the rest with Workday's Add button, then press Fill again.`);
    if (added) (report.tips ??= []).push("Work Experience: enter the From and To dates for each job yourself.");
  }
  async function fillWorkday(doc, data, report) {
    const a = data.applicant;
    const st = usState(a.location);
    const norm = (l) => l.replace(/\b(select one|required)\b/gi, " ").replace(/\s*[*✱]\s*/g, " ").replace(/\s+/g, " ").trim();
    const addNeed = (l) => {
      if (l && !report.needsYou.includes(l)) report.needsYou.push(l);
    };
    const addSkip = (l) => {
      if (l && !report.skipped.includes(l)) report.skipped.push(l);
    };
    await fillExperience(doc, a.experience ?? [], report);
    for (const btn of Array.from(doc.querySelectorAll('button[aria-haspopup="listbox"]'))) {
      if (btn.closest("#jobhunter-banner") || !shown(btn)) continue;
      const current = clean(btn.textContent);
      if (current && !/^select one$/i.test(current)) continue;
      const label = norm(labelFor(btn, doc)) || norm(clean(btn.getAttribute("aria-label")));
      const d = [label, btn.getAttribute("aria-label"), btn.id, btn.getAttribute("name"), btn.getAttribute("data-automation-id")].map((x) => clean(x).toLowerCase()).filter(Boolean).join(" | ");
      const required = /required/i.test(btn.getAttribute("aria-label") ?? "") || btn.getAttribute("aria-required") === "true" || /[*✱]/.test(labelFor(btn, doc));
      let field = "";
      let picked = null;
      const sk = selfIdKind(d);
      if (sk) {
        const answer = a.selfId?.[sk];
        if (!answer) {
          addSkip(label);
          continue;
        }
        field = sk;
        picked = await chooseListbox(doc, btn, (o) => pickOption(sk, answer, o));
        if (!picked) {
          addSkip(label);
          continue;
        }
      } else if (SENSITIVE.test(d)) {
        if (required) addNeed(label);
        else addSkip(label);
        continue;
      } else if (/\b(state|province)\b/.test(d) && !/country/.test(d) && st) {
        field = "state";
        picked = await chooseListbox(doc, btn, (o) => o.findIndex((x) => x.toLowerCase() === st.name.toLowerCase() || x.toUpperCase() === st.abbr));
      } else if (/device type/.test(d)) {
        field = "phoneType";
        picked = await chooseListbox(doc, btn, (o) => o.findIndex((x) => /^(mobile|cell)/i.test(x)));
      }
      if (picked) {
        mark(btn);
        report.filled.push({ field, label });
      } else if (required) addNeed(label);
    }
    const disabilityTicked = Array.from(doc.querySelectorAll('input[type="checkbox"], input[type="radio"]')).some((i) => i.checked && /disability/i.test(labelFor(i, doc)));
    if (disabilityTicked) {
      const now = /* @__PURE__ */ new Date();
      const parts = [["Month", String(now.getMonth() + 1).padStart(2, "0")], ["Day", String(now.getDate()).padStart(2, "0")], ["Year", String(now.getFullYear())]];
      let n = 0;
      for (const [p, v] of parts) {
        const el = doc.querySelector(`input[data-automation-id="dateSection${p}-input"]`);
        if (el && !el.value.trim()) {
          el.focus();
          setValue(el, v);
          n++;
        }
      }
      if (n) report.filled.push({ field: "date", label: "Date (today)" });
    }
    report.tips = [
      ...report.tips ?? [],
      "Workday: press Fill again on each step (My Information, My Experience, Voluntary Disclosures, Self Identify). It never presses Save and Continue.",
      ...report.resumeAttached ? ["Workday reads the attached resume to fill My Experience. Check each job and date it creates."] : []
    ];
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
    b.appendChild(el("div", "Sprung Back", { fontWeight: "700", color: "#6e56cf", marginBottom: "2px" }));
    if (job) b.appendChild(el("div", `${job.title} \xB7 ${job.company}`, { color: "#6b6b72", fontSize: "12px", marginBottom: "8px" }));
    else b.appendChild(el("div", "This page isn't one of your saved jobs, so only your contact details were filled.", { color: "#92400e", fontSize: "12px", marginBottom: "8px" }));
    const line = (ok, text) => b.appendChild(el("div", `${ok ? "\u2713" : "!"}  ${text}`, { color: ok ? "#15803d" : "#b45309", margin: "2px 0" }));
    line(r.filled.length > 0, r.filled.length ? `Filled ${r.filled.length} field${r.filled.length === 1 ? "" : "s"} (green outline)` : "No contact fields found to fill");
    if (r.resumeAttached) line(true, `Attached ${r.resumeAttached}${r.resumeKind === "master" ? " (your master resume)" : ""}`);
    for (const w of r.warnings) line(false, w);
    for (const t of r.tips ?? []) b.appendChild(el("div", `\u2022  ${t}`, { color: "#3f3f46", margin: "4px 0" }));
    if (r.needsYou.length) {
      b.appendChild(el("div", `Still for you (${r.needsYou.length}):`, { fontWeight: "600", marginTop: "8px" }));
      const ul = el("ul", "", { margin: "4px 0 0", paddingLeft: "18px" });
      for (const q of r.needsYou.slice(0, 12)) ul.appendChild(el("li", q));
      b.appendChild(ul);
    }
    b.appendChild(el("div", "Check everything, then press the site's Submit button yourself. Sprung Back never submits.", { marginTop: "10px", color: "#3f3f46" }));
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
      if (!chromeApi?.runtime) return reject(new Error("the Sprung Back extension isn't available"));
      chromeApi.runtime.sendMessage({ type: "markApplied", jobId }, (r) => r?.ok ? resolve("Marked as Applied in Sprung Back \u2713") : reject(new Error(r?.error || "no answer from Sprung Back")));
    });
  }
  globalThis.__jobhunterScan = () => formScore(document);
  globalThis.__jobhunterFill = async (data, onMarkApplied) => {
    const report = fillApplication(document, data);
    if (isWorkday(document)) await fillWorkday(document, data, report);
    showBanner(document, report, data.job, data.job ? onMarkApplied ?? (() => markApplied(data.job.id)) : void 0);
    return report;
  };
})();
