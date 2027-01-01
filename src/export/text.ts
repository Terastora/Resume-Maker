/** Plain text and Markdown, both built from the shared document view. */
import type { ResumeDoc } from '../model/types';
import { buildView, lineText, type DocView, type EntryView, type ViewLine } from '../model/view';
import type { Run } from '../model/rich';

/** Title, organisation, place, dates and link of an entry in the order they are shown. */
export function entryHeadParts(e: EntryView): string[] {
  const names = e.orgFirst ? [e.subtitle, e.title] : [e.title, e.subtitle];
  return [...names, e.location, e.level, e.dates, e.url?.text ?? ''].filter(Boolean);
}

const bulletText = (l: ViewLine) => (l.kind === 'ul' ? '- ' : l.kind === 'ol' ? `${l.n}. ` : '') + lineText(l);

export function viewToText(view: DocView): string {
  const out: string[] = [view.name, view.headline, ...view.contacts.map((c) => c.text)].filter(Boolean);
  for (const s of view.sections) {
    out.push('', s.title.toUpperCase());
    out.push(...s.lines.map(bulletText));
    s.entries.forEach((e, i) => {
      if (i) out.push('');
      const [title, ...rest] = entryHeadParts(e);
      if (title) out.push(title);
      if (rest.length) out.push(rest.join(' | '));
      out.push(...e.fields.map((f) => (f.label ? `${f.label}: ${f.value}` : f.value)), ...e.body.map(bulletText));
    });
  }
  return `${out.join('\n').trim()}\n`;
}

export const toPlainText = (doc: ResumeDoc): string => viewToText(buildView(doc));

const esc = (s: string) => s.replace(/([\\`*_[\]<>])/g, '\\$1');

const mdRuns = (runs: Run[]) =>
  runs
    .map((r) => {
      const [, lead, core, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(r.text)!;
      if (!core) return r.text;
      let s = esc(core);
      if (r.href) s = `[${s}](${r.href})`;
      if (r.italic) s = `*${s}*`;
      if (r.bold) s = `**${s}**`;
      return lead! + s + trail!;
    })
    .join('');

/** Markdown has no underline, so that emphasis is dropped. */
export function toMarkdown(doc: ResumeDoc): string {
  const view = buildView(doc);
  const out: string[] = [];
  if (view.name) out.push(`# ${esc(view.name)}`, '');
  if (view.headline) out.push(esc(view.headline), '');
  if (view.contacts.length) {
    out.push(view.contacts.map((c) => (c.href ? `[${esc(c.text)}](${c.href})` : esc(c.text))).join(' · '), '');
  }
  const lines = (items: ViewLine[], asList = false) => {
    items.forEach((l, i) => {
      const level = l.level ? ` (${esc(l.level)})` : '';
      const mark = l.kind === 'ol' ? `${l.n}. ` : l.kind === 'ul' || asList ? '- ' : '';
      if (!mark && i) out.push('');
      out.push(mark + mdRuns(l.runs) + level);
    });
    if (items.length) out.push('');
  };
  for (const s of view.sections) {
    out.push(`## ${esc(s.title)}`, '');
    lines(s.lines, s.isList);
    for (const e of s.entries) {
      const [title, ...rest] = [
        ...(e.orgFirst ? [e.subtitle, e.title] : [e.title, e.subtitle]),
        e.location,
        e.level,
        e.dates,
      ].filter(Boolean);
      if (title) out.push(`### ${esc(title)}`, '');
      const link = e.url && (e.url.href ? `[${esc(e.url.text)}](${e.url.href})` : esc(e.url.text));
      const meta = [...rest.map(esc), ...(link ? [link] : [])];
      if (meta.length) out.push(meta.join(' · '), '');
      for (const f of e.fields) out.push(esc(f.label ? `${f.label}: ${f.value}` : f.value), '');
      lines(e.body);
    }
  }
  return `${out
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()}\n`;
}
