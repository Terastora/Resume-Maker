/**
 * Review checks. Each rule is independent: to add one, append a function to RULES.
 *
 * The checks look for concrete problems. They deliberately produce no score, because applicant
 * tracking systems differ and none publishes how it ranks documents.
 */
import { contrast } from '../model/color';
import { isEntryEmpty } from '../model/create';
import { isRecognisedDate, isReversed } from '../model/dates';
import type { Design } from '../model/design';
import { parseRich, richText, runsText, safeUrl } from '../model/rich';
import { sectionSpec } from '../model/sections';
import type { ResumeDoc } from '../model/types';
import { resolveDesign } from '../templates';
import { writingFindings } from './writing';

export interface Finding {
  id: string;
  kind: 'content' | 'format' | 'writing';
  severity: 'problem' | 'warning' | 'suggestion';
  message: string;
  section?: string;
  entry?: string;
}

/** Facts that only exist after layout. */
export interface LayoutFacts {
  pages: number;
  design: Design;
  fitFailed: boolean;
  clipped: number;
}

interface Context {
  doc: ResumeDoc;
  design: Design;
  layout?: LayoutFacts;
}
type Rule = (c: Context) => Finding[];

const MIN_READABLE_PT = 9;
const MIN_MARGIN_MM = 10;
const LONG_PARAGRAPH_WORDS = 90;
const LONG_DOCUMENT_PAGES = 3;

const visibleEntries = (doc: ResumeDoc) =>
  doc.sections
    .filter((s) => s.visible && s.mode === 'entries')
    .flatMap((s) => s.entries.filter((e) => e.visible).map((e) => ({ s, e })));

const contact: Rule = ({ doc: { personal: p } }) => {
  const out: Finding[] = [];
  const add = (id: string, severity: Finding['severity'], message: string) =>
    out.push({ id, kind: 'content', severity, message, section: 'header' });
  if (!p.name.trim()) add('name', 'problem', 'Your name is missing.');
  if (!p.email.trim()) add('email', 'problem', 'An email address is missing.');
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email.trim()))
    add('email-form', 'problem', 'The email address looks incomplete.');
  if (!p.phone.trim()) add('phone', 'suggestion', 'No telephone number is given.');
  if (!p.location.trim()) add('location', 'suggestion', 'No location is given. City and country are usually enough.');
  for (const key of ['website', 'linkedin', 'github'] as const) {
    if (p[key].trim() && !safeUrl(p[key]))
      add(`link-${key}`, 'warning', `"${p[key]}" is not a valid web address, so it will not be a link.`);
  }
  return out;
};

const emptyContent: Rule = ({ doc }) =>
  doc.sections
    .filter((s) => s.visible)
    .flatMap((s): Finding[] => {
      const base = { kind: 'content' as const, section: s.id };
      const name = s.title || sectionSpec(s.type).label;
      const empty = s.mode === 'text' ? !s.text.trim() : !s.entries.some((e) => e.visible && !isEntryEmpty(e));
      if (empty)
        return [
          {
            ...base,
            id: `empty:${s.id}`,
            severity: 'warning',
            message: `"${name}" has no content and is left out of the document.`,
          },
        ];
      if (s.mode === 'text') return [];
      return s.entries
        .filter((e) => e.visible)
        .flatMap((e): Finding[] => {
          const spec = sectionSpec(s.type);
          const missing = (['title', 'subtitle'] as const).filter(
            (f) => f in spec.fields && !e[f].trim() && !e.hidden.includes(f),
          );
          const needsDate =
            spec.dates === 'range' &&
            ['experience', 'education', 'internships'].includes(s.type) &&
            !e.start &&
            !e.end &&
            !e.current;
          const labels = [
            ...missing.filter((f) => f === 'title' || spec.organisation).map((f) => spec.fields[f]!.toLowerCase()),
            ...(needsDate ? ['dates'] : []),
          ];
          return labels.length
            ? [
                {
                  ...base,
                  entry: e.id,
                  id: `incomplete:${e.id}`,
                  severity: 'warning',
                  message: `${e.title || e.subtitle || `An entry in "${name}"`}: ${labels.join(' and ')} missing.`,
                },
              ]
            : [];
        });
    });

const dates: Rule = ({ doc }) => {
  const out: Finding[] = [];
  const precision = new Map<number, number>();
  for (const { s, e } of visibleEntries(doc)) {
    const at = { kind: 'content' as const, section: s.id, entry: e.id };
    const name = e.title || e.subtitle || 'Untitled entry';
    if (isReversed(e.start, e.end) && !e.current) {
      out.push({
        ...at,
        id: `reversed:${e.id}`,
        severity: 'problem',
        message: `${name}: the end date is before the start date.`,
      });
    }
    for (const d of [e.start, e.end]) {
      if (!isRecognisedDate(d)) {
        out.push({
          ...at,
          id: `date:${e.id}:${d}`,
          severity: 'suggestion',
          message: `${name}: "${d}" is shown as typed because it was not recognized as a date.`,
        });
      } else if (d) precision.set(d.length, (precision.get(d.length) ?? 0) + 1);
    }
  }
  if (precision.size > 1) {
    out.push({
      id: 'precision',
      kind: 'format',
      severity: 'suggestion',
      message: 'Some dates include a month and others only a year.',
    });
  }
  return out;
};

const links: Rule = ({ doc }) =>
  visibleEntries(doc)
    .filter(({ e }) => e.url.trim() && !safeUrl(e.url))
    .map(({ s, e }) => ({
      id: `url:${e.id}`,
      kind: 'content',
      severity: 'warning',
      section: s.id,
      entry: e.id,
      message: `"${e.url}" is not a valid web address, so it will not be a link.`,
    }));

const paragraphs: Rule = ({ doc }) =>
  doc.sections
    .filter((s) => s.visible)
    .flatMap((s) =>
      [
        ...(s.mode === 'text'
          ? [{ text: s.text, entry: undefined }]
          : s.entries.filter((e) => e.visible).map((e) => ({ text: e.body, entry: e.id }))),
      ].flatMap(({ text, entry }) =>
        parseRich(text)
          .filter((l) => l.kind === 'p' && runsText(l.runs).split(/\s+/).length > LONG_PARAGRAPH_WORDS)
          .map((l, i): Finding => ({
            id: `paragraph:${entry ?? s.id}:${i}`,
            kind: 'content',
            severity: 'suggestion',
            section: s.id,
            ...(entry && { entry }),
            message: `A paragraph in "${s.title}" has ${runsText(l.runs).split(/\s+/).length} words. Shorter paragraphs or bullets are easier to scan.`,
          })),
      ),
    );

const duplicateSkills: Rule = ({ doc }) => {
  const seen = new Map<string, string>();
  const out: Finding[] = [];
  for (const s of doc.sections) {
    if (!s.visible || (s.type !== 'skills' && s.type !== 'interpersonal')) continue;
    const text =
      s.mode === 'text'
        ? richText(s.text)
        : s.entries
            .filter((e) => e.visible)
            .map((e) => [e.title, richText(e.body)].join('\n'))
            .join('\n');
    for (const item of text.split(/[\n,;·|]+/)) {
      const label = item.replace(/^[^:]{1,40}:/, '').trim();
      const key = label.toLocaleLowerCase();
      if (!key) continue;
      if (seen.has(key))
        out.push({
          id: `skill:${key}:${out.length}`,
          kind: 'content',
          severity: 'suggestion',
          section: s.id,
          message: `"${label}" is listed more than once.`,
        });
      seen.set(key, label);
    }
  }
  return out;
};

const readability: Rule = ({ design: d, layout }) => {
  const out: Finding[] = [];
  const add = (id: string, severity: Finding['severity'], message: string) =>
    out.push({ id, kind: 'format', severity, message });
  const used = layout?.design ?? d;
  if (used.fontSize < MIN_READABLE_PT)
    add(
      'size',
      'problem',
      `Text is ${used.fontSize.toFixed(1)} pt. Below ${MIN_READABLE_PT} pt it is hard to read in print.`,
    );
  if (Math.min(used.marginLeft, used.marginRight, used.marginTop, used.marginBottom) < MIN_MARGIN_MM) {
    add(
      'margin',
      'suggestion',
      `A margin is under ${MIN_MARGIN_MM} mm. Some printers cannot print that close to the edge.`,
    );
  }
  const pairs: [string, string, string, string][] = [
    ['contrast-text', 'Text', d.textColor, d.pageColor],
    ['contrast-muted', 'Secondary text', d.mutedColor, d.pageColor],
    ['contrast-accent', 'Accent color', d.accent, d.pageColor],
    ...(d.layout.startsWith('side')
      ? [['contrast-side', 'Side column text', d.sideTextColor, d.sideColor] as [string, string, string, string]]
      : []),
    ...(d.headerStyle === 'band'
      ? [['contrast-band', 'Header text', d.headerTextColor, d.headerColor] as [string, string, string, string]]
      : []),
  ];
  for (const [id, label, fg, bg] of pairs) {
    const ratio = contrast(fg, bg);
    if (ratio < 4.5)
      add(
        id,
        'warning',
        `${label} has a contrast of ${ratio.toFixed(1)}:1 against its background. At least 4.5:1 is recommended.`,
      );
  }
  return out;
};

const extraction: Rule = ({ design: d, doc }) => {
  const out: Finding[] = [];
  const add = (id: string, severity: Finding['severity'], message: string) =>
    out.push({ id, kind: 'format', severity, message });
  if (d.layout !== 'single')
    add(
      'columns',
      'warning',
      'Columns can be read out of order by automated systems. Single-column templates are safer for online applications.',
    );
  if (d.photoShow && doc.photo)
    add('photo', 'suggestion', 'A photograph is included. In some countries employers prefer resumes without one.');
  for (const s of doc.sections) {
    const spec = sectionSpec(s.type);
    if (s.visible && !s.title.trim()) {
      out.push({
        id: `untitled:${s.id}`,
        kind: 'format',
        severity: 'warning',
        section: s.id,
        message: `The ${spec.label.toLowerCase()} section has no heading, so it may not be recognized.`,
      });
    }
  }
  return out;
};

const length: Rule = ({ layout }) => {
  if (!layout) return [];
  const out: Finding[] = [];
  const add = (id: string, severity: Finding['severity'], message: string) =>
    out.push({ id, kind: 'format', severity, message });
  if (layout.fitFailed)
    add(
      'fit',
      'warning',
      'The content does not fit the chosen length at a readable size. Shorten or hide some content, or change the length in Page settings.',
    );
  if (layout.clipped)
    add(
      'clipped',
      'problem',
      'Some content is taller than a page and is cut off. Use a bulleted list style, or divide it.',
    );
  if (layout.pages > LONG_DOCUMENT_PAGES)
    add(
      'pages',
      'suggestion',
      `The document has ${layout.pages} pages. That is usual for academic CVs but long for most applications.`,
    );
  return out;
};

const RULES: Rule[] = [
  contact,
  emptyContent,
  dates,
  links,
  length,
  readability,
  extraction,
  paragraphs,
  duplicateSkills,
  ({ doc }) => writingFindings(doc),
];

const RANK = { problem: 0, warning: 1, suggestion: 2 };

export function runChecks(doc: ResumeDoc, layout?: LayoutFacts): Finding[] {
  const context: Context = { doc, design: resolveDesign(doc), ...(layout && { layout }) };
  return RULES.flatMap((rule) => rule(context)).sort((a, b) => RANK[a.severity] - RANK[b.severity]);
}
