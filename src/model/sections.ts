import type { EntryField, SectionMode } from './types';

export interface SectionSpec {
  label: string;
  group: 'Core' | 'Experience' | 'Skills' | 'Academic' | 'Additional';
  mode: SectionMode;
  /** Singular noun used for "Add …" buttons. */
  item: string;
  fields: Partial<Record<EntryField, string>>;
  /** 'single' shows one date; 'range' shows start and end. */
  dates?: 'range' | 'single';
  /** The subtitle names an organisation, so it may lead the entry. */
  organisation?: boolean;
}

const role = (title: string, subtitle: string, item: string): Omit<SectionSpec, 'label' | 'group'> => ({
  mode: 'entries',
  item,
  dates: 'range',
  fields: { title, subtitle, location: 'Location', dates: 'Dates', url: 'Link', body: 'Description' },
});

const job = (title: string, item: string) => ({ ...role(title, 'Organisation', item), organisation: true });

const dated = (title: string, subtitle: string, item: string): Omit<SectionSpec, 'label' | 'group'> => ({
  mode: 'entries',
  item,
  dates: 'single',
  fields: { title, subtitle, dates: 'Date', url: 'Link', body: 'Details' },
});

const text = { mode: 'text' as const, item: 'entry', fields: { title: 'Title', body: 'Details' } };
const levels = {
  item: 'skill',
  fields: { title: 'Skill or group', level: 'Level', body: 'Details' },
};

/** Adding a section type only requires an entry here. */
export const SECTION_SPECS = {
  summary: { label: 'Professional summary', group: 'Core', ...text },
  objective: { label: 'Career objective', group: 'Core', ...text },
  experience: { label: 'Experience', group: 'Core', ...job('Job title', 'experience') },
  education: {
    label: 'Education',
    group: 'Core',
    ...role('Degree or programme', 'School', 'education'),
    organisation: true,
  },
  projects: { label: 'Projects', group: 'Core', ...role('Project name', 'Technologies or role', 'project') },
  skills: { label: 'Skills', group: 'Skills', ...levels, mode: 'text' },
  interpersonal: { label: 'Interpersonal skills', group: 'Skills', ...levels, mode: 'text' },
  languages: {
    label: 'Languages',
    group: 'Skills',
    mode: 'text',
    item: 'language',
    fields: { title: 'Language', level: 'Level' },
  },
  internships: { label: 'Internships', group: 'Experience', ...job('Position', 'internship') },
  volunteering: { label: 'Volunteer experience', group: 'Experience', ...job('Role', 'role') },
  leadership: { label: 'Leadership', group: 'Experience', ...job('Role', 'role') },
  portfolio: { label: 'Portfolio', group: 'Experience', ...role('Piece', 'Client or medium', 'piece') },
  certifications: {
    label: 'Certifications',
    group: 'Skills',
    ...dated('Certification', 'Issuer', 'certification'),
  },
  licenses: { label: 'Licenses', group: 'Skills', ...dated('License', 'Issuing authority', 'license') },
  development: {
    label: 'Professional development',
    group: 'Skills',
    ...dated('Course or programme', 'Provider', 'course'),
  },
  coursework: {
    label: 'Relevant coursework',
    group: 'Academic',
    ...dated('Course', 'Institution', 'course'),
    mode: 'text',
  },
  research: {
    label: 'Research experience',
    group: 'Academic',
    ...role('Position', 'Lab or institution', 'position'),
    organisation: true,
  },
  publications: { label: 'Publications', group: 'Academic', ...dated('Title', 'Authors and venue', 'publication') },
  conferences: { label: 'Conferences', group: 'Academic', ...dated('Conference', 'Role', 'conference') },
  presentations: { label: 'Presentations', group: 'Academic', ...dated('Title', 'Event', 'presentation') },
  awards: { label: 'Awards', group: 'Additional', ...dated('Award', 'Awarded by', 'award') },
  honors: { label: 'Honors', group: 'Additional', ...dated('Honor', 'Awarded by', 'honor') },
  organizations: { label: 'Organizations', group: 'Additional', ...role('Organization', 'Role', 'organization') },
  memberships: {
    label: 'Memberships',
    group: 'Additional',
    ...role('Organization', 'Membership type', 'membership'),
  },
  references: {
    label: 'References',
    group: 'Additional',
    mode: 'entries',
    item: 'reference',
    fields: { title: 'Name', subtitle: 'Position and organisation', url: 'Email or link', body: 'Contact details' },
  },
  custom: { label: 'Custom section', group: 'Additional', ...role('Title', 'Subtitle', 'entry') },
} satisfies Record<string, SectionSpec>;

export type SectionType = keyof typeof SECTION_SPECS;

export const SECTION_TYPES = Object.keys(SECTION_SPECS) as SectionType[];

export const sectionSpec = (type: SectionType): SectionSpec => SECTION_SPECS[type];

export const SKILL_LEVELS = ['Basic', 'Intermediate', 'Advanced', 'Expert'];

/** Content that suits a narrow column. */
export const COMPACT_SECTIONS: SectionType[] = [
  'skills',
  'interpersonal',
  'languages',
  'certifications',
  'licenses',
  'memberships',
];
