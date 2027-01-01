import type { Design } from './design';
import type { SectionType } from './sections';

/** Schema versions 1–5 belong to the original single-file application. */
export const SCHEMA_VERSION = 10;

export interface CustomField {
  id: string;
  label: string;
  value: string;
}

/** Where copied content came from. Content is only refreshed when the user asks for it. */
export interface SourceRef {
  doc: string;
  entry: string;
}

export type EntryField = 'title' | 'subtitle' | 'location' | 'dates' | 'url' | 'level' | 'body';

export interface Entry {
  id: string;
  visible: boolean;
  title: string;
  subtitle: string;
  location: string;
  /** ISO partial date (YYYY, YYYY-MM, YYYY-MM-DD) or free text the parser did not recognise. */
  start: string;
  end: string;
  current: boolean;
  expected: boolean;
  url: string;
  level: string;
  /** Rich text source, see rich.ts. */
  body: string;
  fields: CustomField[];
  hidden: EntryField[];
  breakBefore: boolean;
  style: Partial<Design>;
  source?: SourceRef;
}

export type SectionMode = 'text' | 'entries';
export type SectionColumn = 'auto' | 'main' | 'side';

export interface Section {
  id: string;
  type: SectionType;
  title: string;
  visible: boolean;
  /** Both `text` and `entries` are kept when the mode changes, so switching never loses content. */
  mode: SectionMode;
  text: string;
  entries: Entry[];
  column: SectionColumn;
  breakBefore: boolean;
  style: Partial<Design>;
}

export interface Personal {
  name: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  website: string;
  linkedin: string;
  github: string;
  extra: CustomField[];
}

export interface Photo {
  /** JPEG, PNG or WebP data URL. */
  src: string;
  /** Focal point, 0–1 on each axis. */
  x: number;
  y: number;
  zoom: number;
}

export interface ResumeDoc {
  app: 'resume-studio';
  version: number;
  id: string;
  kind: 'resume' | 'profile';
  name: string;
  folder: string;
  targetRole: string;
  variantOf?: string;
  lang: string;
  template: string;
  personal: Personal;
  photo: Photo | null;
  sections: Section[];
  /** Overrides only. Anything absent is inherited from the template. */
  design: Partial<Design>;
  created: number;
  updated: number;
  /** Set while the document is in the trash. */
  deleted?: number;
  /** Imported properties this version does not understand, kept so they survive a round trip. */
  unsupported?: Record<string, unknown>;
}

export interface TemplatePreset {
  id: string;
  name: string;
  base: string;
  design: Partial<Design>;
  updated: number;
}

export interface Snapshot {
  id: string;
  docId: string;
  label: string;
  auto: boolean;
  created: number;
  doc: ResumeDoc;
}
