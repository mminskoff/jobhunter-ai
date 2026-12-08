/* PDF export with pdfkit — selectable text, Inter fonts, layout mirroring the original resume. */
import fs from "node:fs";
import path from "node:path";
import PDFDocument from "pdfkit";
import type { ResumeDoc } from "../types";
import { autoBold, segments, TEMPLATE as T } from "./template";

const FONT_DIR = path.join(process.cwd(), "assets", "fonts");

export async function renderPdf(doc: ResumeDoc): Promise<Buffer> {
  const pdf = new PDFDocument({
    size: "LETTER",
    margins: { top: T.margin.top, bottom: 0, left: T.margin.left, right: T.margin.right },
    autoFirstPage: true,
    info: { Title: `${doc.contact.name} — Resume`, Author: doc.contact.name },
    pdfVersion: "1.7",
    tagged: true,
    displayTitle: true,
  });
  pdf.registerFont(T.fonts.regular, path.join(FONT_DIR, "inter-latin-400-normal.woff"));
  pdf.registerFont(T.fonts.medium, path.join(FONT_DIR, "inter-latin-500-normal.woff"));
  pdf.registerFont(T.fonts.semibold, path.join(FONT_DIR, "inter-latin-600-normal.woff"));
  pdf.registerFont(T.fonts.bold, path.join(FONT_DIR, "inter-latin-700-normal.woff"));

  const chunks: Buffer[] = [];
  pdf.on("data", (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((res) => pdf.on("end", () => res(Buffer.concat(chunks))));

  const L = T.margin.left;
  const R = T.page.width - T.margin.right;
  const W = R - L;
  const bottom = T.page.height - T.margin.bottom;
  let page = 1;
  let continuedLabel: string | null = null;
  let freshPage = false; // a continued-section heading was just drawn; skip the gap before the next role

  const rule = (y: number, color: string, width: number, x0 = L) => {
    pdf.save().moveTo(x0, y).lineTo(R, y).lineWidth(width).strokeColor(color).stroke().restore();
  };

  /*
   * Mixed regular/bold text, wrapped by us rather than by pdfkit: pdfkit's `continued` line wrapper
   * breaks lines early when fonts change mid-line. Words are only broken at spaces, so ranges like
   * "2006–2009" and "cross-functional" stay whole. Runs keep their spaces so extracted text reads normally.
   */
  type Run = { text: string; bold: boolean; width: number };
  const layout = (text: string, width: number, size: number, boldAll = false): Run[][] => {
    const lines: Run[][] = [[]];
    let used = 0;
    let pendingSpace: Run | null = null;
    for (const seg of segments(text)) {
      const bold = seg.bold || boldAll;
      pdf.font(bold ? T.fonts.bold : T.fonts.regular).fontSize(size);
      for (const tok of seg.text.split(/(\s+)/)) {
        if (!tok) continue;
        if (/^\s+$/.test(tok)) {
          if (lines[lines.length - 1].length) pendingSpace = { text: " ", bold, width: pdf.widthOfString(" ") };
          continue;
        }
        const w = pdf.widthOfString(tok);
        const line = lines[lines.length - 1];
        const spaceW = pendingSpace ? pendingSpace.width : 0;
        if (line.length && used + spaceW + w > width) {
          lines.push([{ text: tok, bold, width: w }]);
          used = w;
        } else {
          if (pendingSpace) line.push(pendingSpace);
          line.push({ text: tok, bold, width: w });
          used += spaceW + w;
        }
        pendingSpace = null;
      }
    }
    // Merge neighbouring runs of the same weight into one text run per font change.
    return lines.map((l) =>
      l.reduce<Run[]>((acc, r) => {
        const last = acc[acc.length - 1];
        if (last && last.bold === r.bold) {
          last.text += r.text;
          last.width += r.width;
        } else acc.push({ ...r });
        return acc;
      }, []),
    );
  };
  const lineAdvance = (size: number, lineGap: number) => {
    pdf.font(T.fonts.regular).fontSize(size);
    return pdf.currentLineHeight(true) + lineGap;
  };
  const rich = (text: string, x: number, width: number, size: number, opts: { lineGap?: number; color?: string; boldAll?: boolean } = {}) => {
    const lineGap = opts.lineGap ?? T.lineGap.body;
    const adv = lineAdvance(size, lineGap);
    pdf.fillColor(opts.color ?? T.colors.text);
    let y = pdf.y;
    for (const line of layout(text, width, size, opts.boldAll)) {
      let xx = x;
      for (const r of line) {
        pdf.font(r.bold ? T.fonts.bold : T.fonts.regular).fontSize(size);
        pdf.text(r.text, xx, y, { lineBreak: false });
        xx += r.width;
      }
      y += adv;
    }
    pdf.x = x;
    pdf.y = y;
  };
  const measure = (text: string, width: number, size: number, lineGap = T.lineGap.body, bold = false) =>
    layout(text, width, size, bold).length * lineAdvance(size, lineGap);

  const sectionHeading = (label: string) => {
    pdf.y += T.space.sectionBefore;
    const y = pdf.y;
    pdf.font(T.fonts.bold).fontSize(T.size.section).fillColor(T.colors.blue);
    const up = label.toUpperCase();
    pdf.text(up, L, y, { characterSpacing: T.sectionSpacing, lineBreak: false });
    const tw = pdf.widthOfString(up, { characterSpacing: T.sectionSpacing });
    rule(y + T.size.section * 0.55, T.colors.hairline, 0.75, L + tw + 9.5);
    pdf.y = y + T.size.section + T.space.sectionAfter;
  };

  const pageTwoHeader = () => {
    page++;
    pdf.addPage();
    const y = T.margin.top + 4;
    pdf.font(T.fonts.bold).fontSize(T.size.p2name).fillColor(T.colors.blue).text(doc.contact.name, L, y, { lineBreak: false, characterSpacing: -0.4 });
    const meta = `${doc.contact.headline.split("·")[0].trim()} · Page ${page}`;
    pdf.font(T.fonts.regular).fontSize(T.size.p2meta).fillColor(T.colors.muted);
    pdf.text(meta, R - pdf.widthOfString(meta), y + 3, { lineBreak: false });
    rule(y + 24, T.colors.rule, 1.1);
    pdf.y = y + 24 + 4;
    if (continuedLabel) {
      sectionHeading(`${continuedLabel}, continued`);
      freshPage = true;
    }
  };
  const ensure = (h: number) => {
    if (pdf.y + h > bottom) pageTwoHeader();
  };

  /* ---------- Page 1 header ---------- */
  const top = T.margin.top;
  pdf.font(T.fonts.bold).fontSize(T.size.name).fillColor(T.colors.blue).text(doc.contact.name, L, top, { lineBreak: false, characterSpacing: -0.6 });
  pdf.font(T.fonts.medium).fontSize(T.size.headline).fillColor(T.colors.headline).text(doc.contact.headline, L, top + 32, { lineBreak: false });
  const contactLines: [string, boolean][] = [
    [doc.contact.website, true],
    [doc.contact.email, false],
    [doc.contact.phone, false],
  ].filter(([t]) => t) as [string, boolean][];
  contactLines.forEach(([t, strong], i) => {
    pdf.font(strong ? T.fonts.semibold : T.fonts.regular).fontSize(T.size.contact).fillColor(strong ? T.colors.text : T.colors.muted);
    const w = pdf.widthOfString(t);
    const y = top + 5.5 + i * 14.6;
    pdf.text(t, R - w, y, { lineBreak: false, ...(strong ? { link: `https://${t.replace(/^https?:\/\//, "")}`, underline: true } : {}) });
  });
  rule(top + 59, T.colors.rule, 1.25);
  pdf.y = top + 59 + T.space.afterRule;

  /* ---------- Summary ---------- */
  pdf.x = L;
  rich(doc.summary.text, L, W - 12, T.size.summary, { lineGap: T.lineGap.summary });

  /* ---------- Experience ---------- */
  sectionHeading("Experience");
  for (const e of doc.employers) {
    continuedLabel = e.name;
    ensure(60);
    const y = pdf.y;
    pdf.font(T.fonts.bold).fontSize(T.size.employer).fillColor(T.colors.text).text(e.name, L, y, { lineBreak: false });
    pdf.font(T.fonts.regular).fontSize(10).fillColor(T.colors.muted);
    pdf.text(e.dates, R - pdf.widthOfString(e.dates), y + 4, { lineBreak: false });
    pdf.y = y + T.size.employer + T.space.employerAfter;
    e.roles.forEach((r, ri) => {
      const firstBullet = r.bullets[0] ? measure(autoBold(r.bullets[0].text), W - T.bulletIndent, T.size.body) : 0;
      ensure(18 + firstBullet + (ri ? T.space.roleBefore : 0));
      if (ri && !freshPage) pdf.y += T.space.roleBefore;
      freshPage = false;
      const ry = pdf.y;
      pdf.font(T.fonts.bold).fontSize(T.size.role).fillColor(T.colors.text).text(r.unit, L, ry, { continued: true });
      pdf.font(T.fonts.regular).text(` · ${r.title}${r.dates ? `, ${r.dates}` : ""}`);
      pdf.y += T.space.roleAfter;
      for (const b of r.bullets) {
        const text = autoBold(b.text);
        ensure(measure(text, W - T.bulletIndent, T.size.body) + 2);
        const by = pdf.y;
        pdf.font(T.fonts.bold).fontSize(T.size.body).fillColor(T.colors.text).text("•", L + 1, by, { lineBreak: false });
        pdf.y = by;
        rich(text, L + T.bulletIndent, W - T.bulletIndent, T.size.body);
        pdf.y += T.space.bullet;
      }
    });
  }
  continuedLabel = null;

  /* ---------- Earlier experience ---------- */
  if (doc.earlier.length) {
    ensure(70);
    sectionHeading(doc.earlierLabel || "Earlier Experience");
    for (const er of doc.earlier) {
      const text = `**${er.company}** · ${er.title}, ${er.dates} — ${er.fact.text}`;
      ensure(measure(text, W - T.bulletIndent, T.size.body));
      const by = pdf.y;
      pdf.font(T.fonts.bold).fontSize(T.size.body).fillColor(T.colors.text).text("•", L + 1, by, { lineBreak: false });
      pdf.y = by;
      rich(text, L + T.bulletIndent, W - T.bulletIndent, T.size.body);
      pdf.y += T.space.bullet;
    }
  }

  /* ---------- Skills ---------- */
  if (doc.skills.length) {
    ensure(80);
    sectionHeading("Skills");
    for (const s of doc.skills) {
      const h = measure(s.fact.text, W - T.skillLabelWidth, T.size.body, T.lineGap.skills);
      ensure(h);
      const y = pdf.y;
      pdf.font(T.fonts.bold).fontSize(T.size.body).fillColor(T.colors.text).text(s.label, L, y, { width: T.skillLabelWidth - 8 });
      pdf.y = y;
      rich(s.fact.text.replace(/\*\*/g, ""), L + T.skillLabelWidth, W - T.skillLabelWidth, T.size.body, { lineGap: T.lineGap.skills });
      pdf.y = Math.max(pdf.y, y + h) + T.space.skillRow;
    }
  }

  /* ---------- Recognition & Education ---------- */
  const inline = (label: string, items: string[], boldLead: RegExp) => {
    if (!items.length) return;
    const text = items
      .map((t) => {
        const m = t.match(boldLead);
        return m ? `**${m[1]}**${t.slice(m[1].length)}` : t;
      })
      .join(" · ");
    ensure(measure(text, W, T.size.body) + 30);
    sectionHeading(label);
    rich(text, L, W, T.size.body);
  };
  inline("Recognition", doc.recognition.map((f) => f.text), /^(.+?)(?= nominee|, with|$)/);
  inline("Education", doc.education.map((f) => f.text), /^([^,]+)/);

  pdf.end();
  return done;
}

export function writeFile(p: string, buf: Buffer) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, buf);
}
