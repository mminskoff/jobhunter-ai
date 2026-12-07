/* DOCX export — same visual template, real Word paragraphs (ATS-readable). */
import {
  AlignmentType, BorderStyle, Document, Footer, Header, LevelFormat, Packer, PageNumber, Paragraph, TabStopType, TextRun,
  Table, TableRow, TableCell, WidthType, ExternalHyperlink,
} from "docx";
import type { ResumeDoc } from "../types";
import { autoBold, segments, TEMPLATE as T } from "./template";

const FONT = "Inter";
const hex = (c: string) => c.replace("#", "");
const pt = (n: number) => Math.round(n * 2); // docx sizes are half-points
const tw = (n: number) => Math.round(n * 20); // twips

function runs(text: string, size: number, color = T.colors.text, forceBold = false): TextRun[] {
  return segments(text).map((s) => new TextRun({ text: s.text, bold: s.bold || forceBold, size: pt(size), font: FONT, color: hex(color) }));
}

const contentWidth = T.page.width - T.margin.left - T.margin.right;

function sectionHeading(label: string): Paragraph {
  return new Paragraph({
    spacing: { before: tw(T.space.sectionBefore), after: tw(6) },
    border: { bottom: { style: BorderStyle.SINGLE, size: 4, color: hex(T.colors.hairline), space: 2 } },
    keepNext: true,
    children: [new TextRun({ text: label.toUpperCase(), bold: true, size: pt(T.size.section + 0.6), font: FONT, color: hex(T.colors.blue), characterSpacing: 32 })],
  });
}

function bullet(text: string): Paragraph {
  return new Paragraph({
    numbering: { reference: "dots", level: 0 },
    spacing: { after: tw(T.space.bullet), line: 300 },
    children: runs(text, T.size.body),
  });
}

export async function renderDocx(doc: ResumeDoc): Promise<Buffer> {
  const rightTab = [{ type: TabStopType.RIGHT, position: tw(contentWidth) }];
  const children: (Paragraph | Table)[] = [];

  // Header block (page 1)
  children.push(
    new Paragraph({
      tabStops: rightTab,
      spacing: { after: 0 },
      children: [
        new TextRun({ text: doc.contact.name, bold: true, size: pt(T.size.name), font: FONT, color: hex(T.colors.blue) }),
        new TextRun({ text: "\t" }),
        new ExternalHyperlink({
          link: `https://${doc.contact.website.replace(/^https?:\/\//, "")}`,
          children: [new TextRun({ text: doc.contact.website, bold: true, underline: {}, size: pt(T.size.contact), font: FONT, color: hex(T.colors.text) })],
        }),
      ],
    }),
    new Paragraph({
      tabStops: rightTab,
      spacing: { after: 0 },
      children: [
        new TextRun({ text: doc.contact.headline, size: pt(T.size.headline), font: FONT, color: hex(T.colors.muted) }),
        new TextRun({ text: `\t${doc.contact.email}`, size: pt(T.size.contact), font: FONT, color: hex(T.colors.muted) }),
      ],
    }),
    new Paragraph({
      alignment: AlignmentType.RIGHT,
      spacing: { after: tw(10) },
      border: { bottom: { style: BorderStyle.SINGLE, size: 10, color: hex(T.colors.rule), space: 6 } },
      children: [new TextRun({ text: doc.contact.phone, size: pt(T.size.contact), font: FONT, color: hex(T.colors.muted) })],
    }),
    new Paragraph({ spacing: { before: tw(8), line: 320 }, children: runs(doc.summary.text, 10.8) }),
  );

  children.push(sectionHeading("Experience"));
  for (const e of doc.employers) {
    children.push(
      new Paragraph({
        tabStops: rightTab,
        keepNext: true,
        spacing: { before: tw(4), after: tw(4) },
        children: [
          new TextRun({ text: e.name, bold: true, size: pt(T.size.employer), font: FONT }),
          new TextRun({ text: `\t${e.dates}`, size: pt(10), font: FONT, color: hex(T.colors.muted) }),
        ],
      }),
    );
    e.roles.forEach((r, i) => {
      children.push(
        new Paragraph({
          keepNext: true,
          spacing: { before: tw(i ? T.space.roleBefore : 0), after: tw(T.space.roleAfter) },
          children: [
            new TextRun({ text: r.unit, bold: true, size: pt(T.size.role), font: FONT }),
            new TextRun({ text: ` · ${r.title}${r.dates ? `, ${r.dates}` : ""}`, size: pt(T.size.role), font: FONT }),
          ],
        }),
      );
      for (const b of r.bullets) children.push(bullet(autoBold(b.text)));
    });
  }

  if (doc.earlier.length) {
    children.push(sectionHeading(doc.earlierLabel || "Earlier Experience"));
    for (const er of doc.earlier) children.push(bullet(`**${er.company}** · ${er.title}, ${er.dates} — ${er.fact.text}`));
  }

  if (doc.skills.length) {
    children.push(sectionHeading("Skills"));
    const none = { style: BorderStyle.NONE, size: 0, color: "FFFFFF" };
    children.push(
      new Table({
        width: { size: tw(contentWidth), type: WidthType.DXA },
        columnWidths: [tw(T.skillLabelWidth), tw(contentWidth - T.skillLabelWidth)],
        borders: { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none },
        rows: doc.skills.map(
          (s) =>
            new TableRow({
              cantSplit: true,
              children: [
                new TableCell({ width: { size: tw(T.skillLabelWidth), type: WidthType.DXA }, children: [new Paragraph({ spacing: { after: tw(4) }, children: runs(s.label, T.size.body, T.colors.text, true) })] }),
                new TableCell({ width: { size: tw(contentWidth - T.skillLabelWidth), type: WidthType.DXA }, children: [new Paragraph({ spacing: { after: tw(4), line: 290 }, children: runs(s.fact.text, T.size.body) })] }),
              ],
            }),
        ),
      }),
    );
  }
  if (doc.recognition.length) {
    children.push(sectionHeading("Recognition"));
    children.push(new Paragraph({ spacing: { line: 290 }, children: runs(doc.recognition.map((f) => f.text.replace(/^(.+?)(?= nominee|, with|$)/, "**$1**")).join(" · "), T.size.body) }));
  }
  if (doc.education.length) {
    children.push(sectionHeading("Education"));
    children.push(new Paragraph({ spacing: { line: 290 }, children: runs(doc.education.map((f) => f.text.replace(/^([^,]+)/, "**$1**")).join(" · "), T.size.body) }));
  }

  const role = doc.contact.headline.split("·")[0].trim();
  const document = new Document({
    creator: doc.contact.name,
    title: `${doc.contact.name} — Resume`,
    styles: { default: { document: { run: { font: FONT, size: pt(T.size.body), color: hex(T.colors.text) } } } },
    numbering: {
      config: [
        {
          reference: "dots",
          levels: [{ level: 0, format: LevelFormat.BULLET, text: "•", alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: tw(T.bulletIndent + 2), hanging: tw(T.bulletIndent) } } } }],
        },
      ],
    },
    sections: [
      {
        properties: {
          titlePage: true,
          page: {
            size: { width: tw(T.page.width), height: tw(T.page.height) },
            margin: { top: tw(T.margin.top), bottom: tw(T.margin.bottom), left: tw(T.margin.left), right: tw(T.margin.right), header: tw(24) },
          },
        },
        headers: {
          first: new Header({ children: [new Paragraph({ children: [] })] }),
          default: new Header({
            children: [
              new Paragraph({
                tabStops: rightTab,
                border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: hex(T.colors.rule), space: 6 } },
                children: [
                  new TextRun({ text: doc.contact.name, bold: true, size: pt(T.size.p2name), font: FONT, color: hex(T.colors.blue) }),
                  new TextRun({ text: `\t${role} · Page `, size: pt(T.size.p2meta), font: FONT, color: hex(T.colors.muted) }),
                  new TextRun({ children: [PageNumber.CURRENT], size: pt(T.size.p2meta), font: FONT, color: hex(T.colors.muted) }),
                ],
              }),
            ],
          }),
        },
        footers: { default: new Footer({ children: [] }) },
        children,
      },
    ],
  });
  return Packer.toBuffer(document);
}
