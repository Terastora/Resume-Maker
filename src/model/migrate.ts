/**
 * Turns untrusted JSON into a valid document.
 *
 * Nothing from the input is used without being checked, and anything that cannot be used is
 * reported in `warnings` and kept under `unsupported`.
 */
import { newDoc, newEntry, newSection, uid } from './create';
import { parseDate } from './dates';
import { validateDesign, type Design } from './design';
import { escapeRich } from './rich';
import { SECTION_SPECS, SECTION_TYPES, type SectionType } from './sections';
import {
  SCHEMA_VERSION,
  type CustomField,
  type Entry,
  type EntryField,
  type Photo,
  type ResumeDoc,
  type Section,
} from './types';

export interface MigrationResult {
  doc: ResumeDoc;
  warnings: string[];
}

type Raw = Record<string, unknown>;

const MAX_TEXT = 20_000;
const MAX_ITEMS = 500;
export const MAX_PHOTO_CHARS = 6_000_000;
const PHOTO = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/;

const isObj = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v);
const obj = (v: unknown): Raw => (isObj(v) ? v : {});
const list = (v: unknown): Raw[] => (Array.isArray(v) ? v.filter(isObj).slice(0, MAX_ITEMS) : []);
const str = (v: unknown, max = MAX_TEXT): string =>
  typeof v === 'string' ? v.slice(0, max) : typeof v === 'number' && Number.isFinite(v) ? String(v) : '';
const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);
const ratio = (v: unknown, fallback: number): number =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : fallback;
const date = (v: unknown): string => {
  const s = str(v, 60).trim();
  return parseDate(s) ?? s;
};
const time = (v: unknown): number => (typeof v === 'number' && v > 0 && v < 8.64e15 ? v : Date.now());

export const isSafePhoto = (src: unknown): src is string =>
  typeof src === 'string' && src.length <= MAX_PHOTO_CHARS && PHOTO.test(src);

export class ImportError extends Error {}

export function migrate(input: unknown): MigrationResult {
  if (!isObj(input)) throw new ImportError('This file does not contain a resume.');
  if (input.app === 'resume-studio') {
    const version = typeof input.version === 'number' ? input.version : 0;
    const result = fromCurrent(input);
    if (version > SCHEMA_VERSION) {
      result.warnings.unshift('This file was saved by a newer version of Resume Studio. Some settings may be missing.');
    }
    return result;
  }
  if (isObj(input.personal) || Array.isArray(input.order)) return fromLegacy(input);
  throw new ImportError('This JSON file is not a Resume Studio document.');
}

/* ---------- current schema ---------- */

const ENTRY_FIELDS: EntryField[] = ['title', 'subtitle', 'location', 'dates', 'url', 'level', 'body'];
const DOC_KEYS = new Set([...Object.keys(newDoc()), 'variantOf', 'deleted', 'unsupported']);

/** Keeps the first use of an id and replaces repeats, so edits can never target two items. */
function uniqueIds() {
  const seen = new Set<string>();
  return (v: unknown): string => {
    const s = str(v, 64);
    const id = /^[\w-]+$/.test(s) && !seen.has(s) ? s : uid();
    seen.add(id);
    return id;
  };
}

const customFields = (v: unknown, id: (v: unknown) => string): CustomField[] =>
  list(v).map((f) => ({ id: id(f.id), label: str(f.label, 200), value: str(f.value, 2000) }));

function photo(v: unknown): Photo | null {
  const p = obj(v);
  if (!isSafePhoto(p.src)) return null;
  const zoom = typeof p.zoom === 'number' && Number.isFinite(p.zoom) ? Math.min(5, Math.max(1, p.zoom)) : 1;
  return { src: p.src, x: ratio(p.x, 0.5), y: ratio(p.y, 0.5), zoom };
}

function fromCurrent(raw: Raw): MigrationResult {
  const warnings: string[] = [];
  const rejected: string[] = [];
  const id = uniqueIds();
  const entry = (e: Raw): Entry => {
    const src = obj(e.source);
    return {
      id: id(e.id),
      visible: bool(e.visible, true),
      title: str(e.title, 2000),
      subtitle: str(e.subtitle, 2000),
      location: str(e.location, 500),
      start: date(e.start),
      end: date(e.end),
      current: bool(e.current, false),
      expected: bool(e.expected, false),
      url: str(e.url, 2000),
      level: str(e.level, 200),
      body: str(e.body),
      fields: customFields(e.fields, id),
      hidden: Array.isArray(e.hidden) ? ENTRY_FIELDS.filter((f) => (e.hidden as unknown[]).includes(f)) : [],
      breakBefore: bool(e.breakBefore, false),
      style: validateDesign(e.style, rejected),
      ...(str(src.doc) && str(src.entry) && { source: { doc: str(src.doc, 64), entry: str(src.entry, 64) } }),
    };
  };
  const sections = list(raw.sections).map((s): Section => {
    const known = SECTION_TYPES.includes(s.type as SectionType);
    const type = known ? (s.type as SectionType) : 'custom';
    if (!known)
      warnings.push(
        `Section "${str(s.title, 80) || 'Untitled'}" has an unknown type and was opened as a custom section.`,
      );
    return {
      id: id(s.id),
      type,
      title: typeof s.title === 'string' ? str(s.title, 300) : SECTION_SPECS[type].label,
      visible: bool(s.visible, true),
      mode: s.mode === 'text' || s.mode === 'entries' ? s.mode : SECTION_SPECS[type].mode,
      text: str(s.text),
      entries: list(s.entries).map(entry),
      column: s.column === 'main' || s.column === 'side' ? s.column : 'auto',
      breakBefore: bool(s.breakBefore, false),
      style: validateDesign(s.style, rejected),
    };
  });
  const p = obj(raw.personal);
  const pic = photo(raw.photo);
  if (raw.photo && !pic) warnings.push('The photograph could not be read and was left out.');
  const unsupported: Raw = { ...obj(raw.unsupported) };
  for (const k of Object.keys(raw)) if (!DOC_KEYS.has(k)) unsupported[k] = raw[k];
  const design = validateDesign(raw.design, rejected);
  if (rejected.length) {
    warnings.push(`Some design settings were not recognised and were reset: ${[...new Set(rejected)].join(', ')}.`);
  }
  const extras = Object.keys(unsupported);
  if (extras.length) warnings.push(`Unsupported properties were kept but have no effect: ${extras.join(', ')}.`);
  const now = Date.now();
  const doc = newDoc({
    id: id(raw.id),
    kind: raw.kind === 'profile' ? 'profile' : 'resume',
    name: str(raw.name, 200).trim() || 'Untitled resume',
    folder: str(raw.folder, 100),
    targetRole: str(raw.targetRole, 200),
    lang: /^[a-z]{2,3}(-[A-Za-z0-9]{2,8})*$/.test(str(raw.lang)) ? str(raw.lang) : 'en',
    template: str(raw.template, 64) || 'minimal',
    personal: {
      name: str(p.name, 500),
      headline: str(p.headline, 500),
      email: str(p.email, 500),
      phone: str(p.phone, 200),
      location: str(p.location, 500),
      website: str(p.website, 2000),
      linkedin: str(p.linkedin, 2000),
      github: str(p.github, 2000),
      extra: customFields(p.extra, id),
    },
    photo: pic,
    sections,
    design,
    created: raw.created ? time(raw.created) : now,
    updated: raw.updated ? time(raw.updated) : now,
    ...(str(raw.variantOf) && { variantOf: str(raw.variantOf, 64) }),
    ...(typeof raw.deleted === 'number' && { deleted: time(raw.deleted) }),
    ...(extras.length && { unsupported }),
  });
  return { doc, warnings };
}

/* ---------- versions 1–5 ---------- */

type LegacyKey =
  'summary' | 'experience' | 'education' | 'projects' | 'skills' | 'certifications' | 'languages' | 'awards';

const LEGACY_ORDER: LegacyKey[] = [
  'summary',
  'education',
  'experience',
  'projects',
  'skills',
  'certifications',
  'awards',
  'languages',
];
const LEGACY_TITLES: Record<LegacyKey, string> = {
  summary: 'Summary',
  experience: 'Experience',
  education: 'Education',
  projects: 'Projects',
  skills: 'Skills',
  certifications: 'Certifications',
  languages: 'Languages',
  awards: 'Awards',
};
const LEGACY_SIMPLE = new Set<LegacyKey>(['skills', 'certifications', 'languages', 'awards']);

/** Spacing presets of the original application (CSS pixels at 96 dpi) and its fully compressed state. */
const LEGACY_DENSITY = {
  compact: { fs: 12.4, lh: 1.34, secgap: 11, entrygap: 7, pady: 36, padx: 44 },
  normal: { fs: 13.5, lh: 1.42, secgap: 16, entrygap: 11, pady: 52, padx: 56 },
  spacious: { fs: 14.6, lh: 1.52, secgap: 20, entrygap: 14, pady: 60, padx: 64 },
};
const LEGACY_TIGHT = { fs: 10.5, lh: 1.19, secgap: 5.5, entrygap: 3.5, pady: 22, padx: 30 };
const PT_PER_PX = 0.75;
const MM_PER_PX = 25.4 / 96;
const MM_PER_INCH = 25.4;

const textLines = (v: unknown) =>
  str(v)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
const asBullets = (v: unknown) =>
  textLines(v)
    .map((l) => `- ${escapeRich(l)}`)
    .join('\n');
const asLines = (v: unknown) => textLines(v).map(escapeRich).join('\n');

function legacyEntry(key: LegacyKey, x: Raw): Entry {
  const base = { location: str(x.location, 500), start: date(x.start), end: date(x.end) };
  switch (key) {
    case 'experience':
      return newEntry({
        ...base,
        title: str(x.role),
        subtitle: str(x.company),
        current: x.current === true,
        body: asBullets(x.bullets),
      });
    case 'education':
      return newEntry({ ...base, title: str(x.degree), subtitle: str(x.school), body: asBullets(x.notes) });
    case 'projects':
      return newEntry({ title: str(x.name), subtitle: str(x.tech), url: str(x.link), body: asBullets(x.bullets) });
    case 'certifications':
      return newEntry({
        title: str(x.name),
        subtitle: str(x.issuer),
        start: date(x.date),
        fields: x.id ? [{ id: uid(), label: 'Credential ID', value: str(x.id, 300) }] : [],
      });
    case 'awards':
      return newEntry({ title: str(x.title), start: date(x.date), body: asLines(x.note) });
    default:
      return newEntry({ title: str(x.name), level: str(x.level, 100) });
  }
}

function legacyDesign(d: Raw): Partial<Design> {
  const density = LEGACY_DENSITY[d.density as keyof typeof LEGACY_DENSITY] ?? LEGACY_DENSITY.normal;
  // With auto-fit on, compression was recalculated on every change, so only the intent is carried over.
  const auto = d.autoFit === true;
  const k = auto ? 0 : ratio(d.fitK, 0);
  const mix = (key: keyof typeof LEGACY_TIGHT) => density[key] + (LEGACY_TIGHT[key] - density[key]) * k;
  const scale = typeof d.padScale === 'number' && Number.isFinite(d.padScale) ? d.padScale : 1;
  const round = (n: number) => Math.round(n * 100) / 100;
  const padY = round(mix('pady') * scale * MM_PER_PX);
  const padX = round(mix('padx') * scale * MM_PER_PX);
  const font = str(d.font);
  const family = font.includes('monospace')
    ? 'IBM Plex Mono'
    : (['Source Serif 4', 'Lora', 'Merriweather'].find((f) => font.includes(f)) ?? 'Inter');
  const listStyle = { inline: 'inline', bullets: 'bullets', columns: 'columns' }[str(d.skillsLayout)];
  return validateDesign({
    fontBody: family,
    fontSize: round(mix('fs') * PT_PER_PX),
    lineHeight: round(mix('lh')),
    sectionGap: round(mix('secgap') * PT_PER_PX),
    entryGap: round(mix('entrygap') * PT_PER_PX),
    marginTop: padY,
    marginBottom: padY,
    marginLeft: padX,
    marginRight: padX,
    accent: str(d.accent) || '#2563eb',
    ...(d.template === 'modern' && { headerColor: str(d.accent) || '#2563eb' }),
    lengthMode: auto ? 'strict1' : 'auto',
    ...(d.template !== 'elegant' && str(d.bodyCols) === '2' && { layout: 'two-equal' }),
    photoShow: d.showPhoto === true,
    photoSize: round((Number(d.photoSize) || 2) * MM_PER_INCH),
    photoShape: str(d.photoShape) || 'square',
    photoPosition: d.photoPos === 'right' ? 'end' : 'start',
    ...(listStyle && { listStyle }),
  });
}

const LEGACY_KEYS = new Set<string>([
  'v',
  'design',
  'titles',
  'mode',
  'simple',
  'show',
  'order',
  'custom',
  'personal',
  ...LEGACY_ORDER,
]);

function fromLegacy(raw: Raw): MigrationResult {
  const warnings: string[] = [];
  const design = obj(raw.design);
  const titles = obj(raw.titles);
  const modes = obj(raw.mode);
  const simple = obj(raw.simple);
  const show = obj(raw.show);
  const p = obj(raw.personal);
  const listed = (Array.isArray(raw.order) ? raw.order : []).filter((k): k is LegacyKey =>
    LEGACY_ORDER.includes(k as LegacyKey),
  );
  const order = [...new Set([...listed, ...LEGACY_ORDER])];

  const sections = order.map((key): Section => {
    const entries = list(raw[key]).map((x) => legacyEntry(key, x));
    const text = key === 'summary' ? asLines(p.summary) : asLines(simple[key]);
    const requested = modes[key] === 'simple' ? 'text' : modes[key] === 'detailed' ? 'entries' : undefined;
    let mode: Section['mode'] =
      key === 'summary' ? 'text' : (requested ?? (LEGACY_SIMPLE.has(key) ? 'text' : 'entries'));
    // Versions 1–2 stored short lists only as entries; show whichever representation has content.
    if (mode === 'text' && !text && entries.length) mode = 'entries';
    return newSection(key, {
      title: str(titles[key], 300) || LEGACY_TITLES[key],
      visible: show[key] !== false,
      mode,
      text,
      entries,
      // The original always rendered these two as bullet lists.
      ...((key === 'certifications' || key === 'awards') && { style: { listStyle: 'bullets' as const } }),
    });
  });
  for (const c of list(raw.custom)) {
    sections.push(
      newSection('custom', {
        title: str(c.title, 300) || 'Section',
        visible: c.show !== false,
        mode: 'text',
        text: asBullets(c.items),
      }),
    );
  }

  let pic: Photo | null = null;
  if (design.photo) {
    if (isSafePhoto(design.photo)) pic = { src: design.photo, x: 0.5, y: 0.22, zoom: 1 };
    else warnings.push('The photograph could not be read and was left out.');
  }
  const unsupported = Object.fromEntries(Object.entries(raw).filter(([k]) => !LEGACY_KEYS.has(k)));
  const extras = Object.keys(unsupported);
  if (extras.length) warnings.push(`Unsupported properties were kept but have no effect: ${extras.join(', ')}.`);

  const name = str(p.name, 500);
  const template = ['classic', 'modern', 'elegant'].includes(str(design.template)) ? str(design.template) : 'classic';
  const doc = newDoc({
    name: name ? `${name} resume` : 'Imported resume',
    template,
    personal: {
      name,
      headline: str(p.title, 500),
      email: str(p.email, 500),
      phone: str(p.phone, 200),
      location: str(p.location, 500),
      website: str(p.website, 2000),
      linkedin: str(p.linkedin, 2000),
      github: str(p.github, 2000),
      extra: [],
    },
    photo: pic,
    sections,
    design: legacyDesign(design),
    ...(extras.length && { unsupported }),
  });
  return { doc, warnings };
}
