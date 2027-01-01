/**
 * The shared document representation.
 *
 * The preview, pagination, print, PDF, DOCX, Markdown, plain text and the review checks all read
 * this structure, so what is hidden, renamed or reordered is decided in exactly one place.
 */
import { isEntryEmpty } from './create';
import { formatRange } from './dates';
import type { Design } from './design';
import { parseRich, richText, runsText, safeUrl, type Line, type Run } from './rich';
import { sectionSpec, type SectionType } from './sections';
import { mix, readable } from './color';
import { resolveDesign, templateById } from '../templates';
import type { Entry, EntryField, Photo, ResumeDoc, Section } from './types';

export interface ContactView {
  text: string;
  href?: string;
}

export interface EntryView {
  id: string;
  design: Design;
  title: string;
  subtitle: string;
  location: string;
  dates: string;
  url?: ContactView;
  level: string;
  fields: { label: string; value: string }[];
  body: Line[];
  breakBefore: boolean;
  /** Show the organisation before the title. */
  orgFirst: boolean;
}

/** A line that may originate from a structured entry, such as a skill with a level. */
export interface ViewLine extends Line {
  entryId?: string;
  level?: string;
}

export interface SectionView {
  id: string;
  type: SectionType;
  title: string;
  column: 'main' | 'side';
  design: Design;
  breakBefore: boolean;
  /** Free text or a short list, used when `entries` is empty. */
  lines: ViewLine[];
  /** True when `lines` is a short list laid out by the `listStyle` property. */
  isList: boolean;
  entries: EntryView[];
}

export interface DocView {
  lang: string;
  design: Design;
  name: string;
  headline: string;
  contacts: ContactView[];
  photo: Photo | null;
  sections: SectionView[];
}

const LIST_TYPES = new Set<SectionType>([
  'skills',
  'interpersonal',
  'languages',
  'certifications',
  'licenses',
  'awards',
  'honors',
  'memberships',
  'coursework',
]);

/** Entries of these types are a name with an optional level, so they render as list items. */
const LEVEL_TYPES = new Set<SectionType>(['skills', 'interpersonal', 'languages']);

export const isListType = (t: SectionType) => LIST_TYPES.has(t);

const contact = (text: string, link = false): ContactView => {
  const href = link ? safeUrl(text) : null;
  // The scheme adds nothing for a reader; the link target keeps it.
  return {
    text: text
      .trim()
      .replace(/^https?:\/\/(www\.)?/i, '')
      .replace(/\/$/, ''),
    ...(href && { href }),
  };
};

function levelLine(e: EntryView): ViewLine {
  const detail = e.body.flatMap((l, i) => [...(i ? [{ text: ', ' }] : []), ...l.runs]);
  const runs: Run[] =
    detail.length && e.title ? [{ text: `${e.title}:`, bold: true }, { text: ' ' }, ...detail] : detail;
  return {
    kind: 'p',
    gap: false,
    runs: runs.length ? runs : [{ text: e.title }],
    entryId: e.id,
    ...(e.level && { level: e.level }),
  };
}

/** "Languages: Python, Go" reads better with its label emphasised. */
function emphasiseLabel(line: Line): Line {
  const first = line.runs[0];
  const m =
    line.runs.length === 1 && first && !first.href && !first.bold ? /^([^:]{1,40}:)(\s.*)$/.exec(first.text) : null;
  if (!m) return line;
  const runs: Run[] = [{ text: m[1]!, bold: true }, { text: m[2]! }];
  return { ...line, runs };
}

function entryView(e: Entry, s: Section, d: Design, lang: string): EntryView {
  const spec = sectionSpec(s.type);
  const show = (f: EntryField) => f in spec.fields && !e.hidden.includes(f);
  const labels = { format: d.dateFormat, present: d.presentLabel, expected: d.expectedLabel, lang };
  const range = spec.dates === 'single' ? { ...e, end: '', current: false, expected: false } : e;
  return {
    id: e.id,
    design: d,
    title: show('title') ? e.title.trim() : '',
    subtitle: show('subtitle') ? e.subtitle.trim() : '',
    location: show('location') ? e.location.trim() : '',
    dates: show('dates') ? formatRange(range, labels) : '',
    ...(show('url') && e.url.trim() && { url: contact(e.url, true) }),
    level: show('level') ? e.level.trim() : '',
    fields: e.fields.filter((f) => f.value.trim()).map((f) => ({ label: f.label.trim(), value: f.value.trim() })),
    body: show('body') ? parseRich(e.body) : [],
    breakBefore: e.breakBefore,
    orgFirst: d.entryLayout === 'org-first' && !!spec.organisation && show('subtitle') && !!e.subtitle.trim(),
  };
}

/** Colors for text on the side column, where the page's own accent may be unreadable. */
export const onSide = (d: Design): Design => ({
  ...d,
  textColor: d.sideTextColor,
  mutedColor: mix(d.sideTextColor, d.sideColor, 0.22),
  accent: readable(d.accent, d.sideColor, d.sideTextColor),
  pageColor: d.sideColor,
});

/** `adjust` is applied to every resolved design; the page fitting uses it to tighten spacing. */
export function buildView(doc: ResumeDoc, adjust: (d: Design) => Design = (d) => d): DocView {
  const template = templateById(doc.template);
  const base = resolveDesign(doc);
  const design = adjust(base);
  const hasSide = design.layout === 'side-left' || design.layout === 'side-right';
  const p = doc.personal;
  const sections: SectionView[] = [];
  for (const s of doc.sections) {
    if (!s.visible) continue;
    const auto = template.sideSections.includes(s.type) ? 'side' : 'main';
    const own: Design = { ...base, ...s.style };
    const column = hasSide ? (s.column === 'auto' ? auto : s.column) : 'main';
    const tone = (x: Design) => (column === 'side' ? onSide(x) : x);
    const d = tone(adjust(own));
    const isList = isListType(s.type);
    const entries =
      s.mode === 'entries'
        ? s.entries
            .filter((e) => e.visible && !isEntryEmpty(e))
            .map((e) => entryView(e, s, tone(adjust({ ...own, ...e.style })), doc.lang))
        : [];
    const asLines = s.mode === 'entries' && LEVEL_TYPES.has(s.type);
    const lines = asLines
      ? entries.map(levelLine)
      : s.mode === 'text'
        ? parseRich(s.text).map((l) => (isList ? emphasiseLabel(l) : l))
        : [];
    if (!entries.length && !lines.length) continue;
    sections.push({
      id: s.id,
      type: s.type,
      title: s.title.trim(),
      column,
      design: d,
      breakBefore: s.breakBefore,
      lines,
      isList,
      entries: asLines ? [] : entries,
    });
  }
  return {
    lang: doc.lang,
    design,
    name: p.name.trim(),
    headline: p.headline.trim(),
    contacts: [
      ...[p.email, p.phone, p.location, p.website, p.linkedin, p.github].map((v, i) => contact(v, i !== 1 && i !== 2)),
      ...p.extra.map((f) => {
        const c = contact(f.value, true);
        return f.label.trim() && c.text ? { ...c, text: `${f.label.trim()}: ${c.text}` } : c;
      }),
    ].filter((c) => c.text),
    photo: design.photoShow ? doc.photo : null,
    sections,
  };
}

/** All text of an entry, used by the writing and keyword checks. */
export const entryText = (e: Entry): string =>
  [e.title, e.subtitle, e.location, e.level, richText(e.body), ...e.fields.map((f) => f.value)]
    .filter(Boolean)
    .join('\n');

export const lineText = (l: ViewLine): string => runsText(l.runs) + (l.level ? ` (${l.level})` : '');
