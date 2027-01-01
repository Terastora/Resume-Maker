/**
 * Builds a draft resume from plain text or Markdown.
 *
 * Free-form resumes cannot be read reliably, so this keeps every line: anything it cannot place
 * stays in the nearest section for the user to sort out.
 */
import { newDoc, newEntry, newSection } from '../model/create';
import { parseDate } from '../model/dates';
import { escapeRich, safeUrl } from '../model/rich';
import { SECTION_SPECS, type SectionType } from '../model/sections';
import type { Entry, ResumeDoc, Section } from '../model/types';

const HEADINGS: [RegExp, SectionType][] = [
  [/^(professional |career |executive )?(summary|profile)$|^about( me)?$/, 'summary'],
  [/^(career )?objective$/, 'objective'],
  [
    /^((work|professional|relevant|employment) )?(experience|history|employment)$|^(employment|work) history$/,
    'experience',
  ],
  [/^internships?$/, 'internships'],
  [/^education( and training)?$|^academic background$/, 'education'],
  [/^((personal|selected|key|academic) )?projects$/, 'projects'],
  [/^((technical|core|key|professional) )?(skills|competencies)( and tools)?$|^technologies$/, 'skills'],
  [/^(soft|interpersonal) skills$/, 'interpersonal'],
  [/^certifications?( and licen[cs]es)?$|^certificates$/, 'certifications'],
  [/^licen[cs]es$/, 'licenses'],
  [/^(selected )?publications$/, 'publications'],
  [/^research( experience)?$/, 'research'],
  [/^awards?( and honou?rs)?$/, 'awards'],
  [/^honou?rs( and awards)?$/, 'honors'],
  [/^volunteer(ing|( experience| work))?$/, 'volunteering'],
  [/^leadership( experience)?$/, 'leadership'],
  [/^languages$/, 'languages'],
  [/^references$/, 'references'],
  [/^(relevant )?coursework$/, 'coursework'],
  [/^conferences$/, 'conferences'],
  [/^presentations$|^talks$/, 'presentations'],
  [/^(professional )?memberships$/, 'memberships'],
  [/^professional development$|^training$/, 'development'],
];

const clean = (s: string) =>
  s
    .replace(/^#{1,6}\s+/, '')
    .replace(/^[*_]{1,3}|[*_]{1,3}$/g, '')
    .trim();

function headingType(line: string): SectionType | null {
  const key = clean(line)
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/[:\s]+$/, '')
    .replace(/\s+/g, ' ');
  return key.length > 45 ? null : (HEADINGS.find(([re]) => re.test(key))?.[1] ?? null);
}

const MONTH = '(?:jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]{0,6}';
const DATE = String.raw`(?:\d{1,2}[/.-]\d{4}|\d{4}-\d{2}|(?:\d{1,2}\s+)?${MONTH}\.?,?\s+\d{4}|\d{4})`;
const RANGE = new RegExp(
  String.raw`\(?\b(${DATE})\s*(?:[-–—]|to|until)\s*(${DATE}|present|current|now|ongoing)\b\)?`,
  'i',
);
const SINGLE = new RegExp(String.raw`[\s,(|]+(${DATE})\)?$`, 'i');
const BULLET = /^(?:[-*•◦▪‣·–])\s+/;
const EMAIL = /[^\s@|,;<>()]+@[^\s@|,;<>()]+\.[^\s@|,;<>()]+/;
const PHONE = /(?:\+|\(|\b)\d[\d\s().-]{6,}\d/;
const LINK = /(?:https?:\/\/)?(?:[\w-]+\.)+[a-z]{2,}(?:\/[^\s|,;)]*)?/i;

const tidy = (s: string) =>
  s
    .replace(/\t+/g, ' ')
    .replace(/^[\s|,–—-]+|[\s|,–—-]+$/g, '')
    .replace(/\s{2,}/g, ' ');

function startEntry(line: string): Entry | null {
  const range = RANGE.exec(line);
  const single = range ? null : SINGLE.exec(line);
  const m = range ?? single;
  if (!m) return null;
  const head = tidy(line.replace(m[0], ' '));
  const ongoing = !!range && !/\d/.test(m[2]!);
  const [title = '', ...rest] = head.split(/\s+[|–—]\s+|\s{2,}/);
  return newEntry({
    title: clean(title),
    subtitle: clean(rest.join(', ')),
    start: parseDate(m[1]!) ?? m[1]!,
    end: range && !ongoing ? (parseDate(m[2]!) ?? m[2]!) : '',
    current: ongoing,
  });
}

function fillSection(s: Section, lines: string[]): void {
  const content = lines.map((l) => l.trim()).filter(Boolean);
  if (SECTION_SPECS[s.type].mode === 'text') {
    s.text = content
      .map((l) => (BULLET.test(l) ? `- ${escapeRich(clean(l.replace(BULLET, '')))}` : escapeRich(clean(l))))
      .join('\n');
    return;
  }
  let pending: string[] = [];
  let entry: Entry | undefined;
  const append = (text: string) => {
    entry ??= s.entries[s.entries.push(newEntry()) - 1]!;
    entry.body += (entry.body ? '\n' : '') + text;
  };
  const release = () => {
    for (const p of pending) append(escapeRich(p));
    pending = [];
  };
  for (const line of content) {
    if (BULLET.test(line)) {
      release();
      append(`- ${escapeRich(clean(line.replace(BULLET, '')))}`);
      continue;
    }
    const next = startEntry(line);
    if (next) {
      // An entry title often sits on the line above its dates.
      const above = pending.pop();
      release();
      if (above) {
        next.subtitle = [next.title, next.subtitle].filter(Boolean).join(', ');
        next.title = clean(above);
      }
      entry = s.entries[s.entries.push(next) - 1]!;
    } else if (entry && !entry.body && !entry.subtitle) entry.subtitle = clean(line);
    else {
      release();
      pending.push(clean(line));
    }
  }
  release();
}

export function parseResumeText(source: string, name: string): ResumeDoc {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const doc = newDoc({ name, sections: [] });
  const groups: { type: SectionType | null; title: string; lines: string[] }[] = [{ type: null, title: '', lines: [] }];
  for (const line of lines) {
    const type = headingType(line);
    const markdownHeading = /^##\s+/.test(line);
    if (type || markdownHeading)
      groups.push({ type: type ?? 'custom', title: clean(line).replace(/:$/, ''), lines: [] });
    else groups.at(-1)!.lines.push(line);
  }

  const intro = groups
    .shift()!
    .lines.map((l) => l.trim())
    .filter(Boolean);
  const { personal } = doc;
  const leftover: string[] = [];
  intro.forEach((raw, i) => {
    let line = raw.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, '$1');
    const take = (re: RegExp) => {
      const m = re.exec(line);
      if (!m) return '';
      line = line.replace(m[0], ' ');
      return m[0].trim();
    };
    if (i === 0) {
      personal.name = clean(line);
      return;
    }
    const email = take(EMAIL);
    if (email && !personal.email) personal.email = email;
    for (let url = take(LINK); url; url = take(LINK)) {
      if (!safeUrl(url)) continue;
      if (/linkedin\./i.test(url) && !personal.linkedin) personal.linkedin = url;
      else if (/github\./i.test(url) && !personal.github) personal.github = url;
      else if (!personal.website) personal.website = url;
      else personal.extra.push({ id: crypto.randomUUID().slice(0, 13), label: '', value: url });
    }
    const phone = take(PHONE);
    if (phone && !personal.phone) personal.phone = phone;
    const rest = tidy(line.replace(/\s*[|•·]\s*/g, ' | '))
      .replace(/(?:\s*\|\s*)+/g, ' | ')
      .replace(/^ \| | \| $/g, '')
      .trim();
    if (!rest) return;
    if (email || phone) {
      if (!personal.location) personal.location = clean(rest);
      else leftover.push(rest);
    } else if (!personal.headline && i <= 2) personal.headline = clean(rest);
    else leftover.push(rest);
  });
  if (leftover.length)
    doc.sections.push(newSection('summary', { text: leftover.map((l) => escapeRich(clean(l))).join('\n') }));
  for (const g of groups) {
    const s = newSection(g.type!, { title: g.title || SECTION_SPECS[g.type!].label });
    fillSection(s, g.lines);
    doc.sections.push(s);
  }
  return doc;
}
