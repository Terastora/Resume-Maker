import { SECTION_SPECS, type SectionType } from './sections';
import { SCHEMA_VERSION, type Entry, type Personal, type ResumeDoc, type Section } from './types';

export const uid = (): string => crypto.randomUUID().slice(0, 13);

/** Deep copy of plain data. Strings are shared, so an embedded photograph costs nothing per undo step. */
export function clone<T>(v: T): T {
  if (Array.isArray(v)) return v.map(clone) as T;
  if (v && typeof v === 'object') {
    return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clone(x)])) as T;
  }
  return v;
}

export const newEntry = (init: Partial<Entry> = {}): Entry => ({
  id: uid(),
  visible: true,
  title: '',
  subtitle: '',
  location: '',
  start: '',
  end: '',
  current: false,
  expected: false,
  url: '',
  level: '',
  body: '',
  fields: [],
  hidden: [],
  breakBefore: false,
  style: {},
  ...init,
});

export const newSection = (type: SectionType, init: Partial<Section> = {}): Section => ({
  id: uid(),
  type,
  title: SECTION_SPECS[type].label,
  visible: true,
  mode: SECTION_SPECS[type].mode,
  text: '',
  entries: [],
  column: 'auto',
  breakBefore: false,
  style: {},
  ...init,
});

export const emptyPersonal = (): Personal => ({
  name: '',
  headline: '',
  email: '',
  phone: '',
  location: '',
  website: '',
  linkedin: '',
  github: '',
  extra: [],
});

export function newDoc(init: Partial<ResumeDoc> = {}): ResumeDoc {
  const now = Date.now();
  return {
    app: 'resume-studio',
    version: SCHEMA_VERSION,
    id: uid(),
    kind: 'resume',
    name: 'Untitled resume',
    folder: '',
    targetRole: '',
    lang: 'en',
    template: 'minimal',
    personal: emptyPersonal(),
    photo: null,
    sections: (['summary', 'experience', 'education', 'projects', 'skills'] as const).map((t) => newSection(t)),
    design: {},
    created: now,
    updated: now,
    ...init,
  };
}

/** Copies an entry, giving it and its custom fields new identifiers. */
export const copyEntry = (e: Entry): Entry => ({
  ...clone(e),
  id: uid(),
  fields: e.fields.map((f) => ({ ...f, id: uid() })),
});

export const copySection = (s: Section): Section => ({ ...clone(s), id: uid(), entries: s.entries.map(copyEntry) });

/** Independent copy of a document. `link` records where entries came from so they can be refreshed on request. */
export function copyDoc(d: ResumeDoc, init: Partial<ResumeDoc>, link = false): ResumeDoc {
  const sections = d.sections.map((s) => ({
    ...clone(s),
    id: uid(),
    entries: s.entries.map((e) => ({ ...copyEntry(e), ...(link && { source: { doc: d.id, entry: e.id } }) })),
  }));
  const now = Date.now();
  return { ...clone(d), id: uid(), sections, created: now, updated: now, ...init };
}

export const isEntryEmpty = (e: Entry): boolean =>
  ![e.title, e.subtitle, e.location, e.start, e.end, e.url, e.level, e.body, ...e.fields.map((f) => f.value)].some(
    (v) => v.trim(),
  );
