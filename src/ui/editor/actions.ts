/** Structural changes to the open document, shared by buttons, menus and shortcuts. */
import { clone, copyEntry, copySection, newEntry, newSection } from '../../model/create';
import { PROPS, type Design, type DesignKey } from '../../model/design';
import { sectionSpec, type SectionType } from '../../model/sections';
import type { Entry, ResumeDoc, Section } from '../../model/types';
import { notify } from '../../state/app';
import { edit, editEntry, editSection, editor, findEntry, findSection, move, select, undo } from '../../state/editor';
import { createStore } from '../../state/store';

const doc = () => editor.get().doc;

/** Copied entries stay available when another document is opened. */
export const clipboard = createStore<{ entry: Entry | null; style: Partial<Design> | null }>({
  entry: null,
  style: null,
});

/** Copies the style changes of a section or entry. Properties the target cannot override are left out when pasting. */
export const copyStyle = (style: Partial<Design>): void => {
  clipboard.set({ style: clone(style) });
  notify('Formatting copied.');
};

export function pasteStyle(section: string, entry?: string): void {
  const { style } = clipboard.get();
  if (!style) return;
  const scope = entry ? 'entry' : 'section';
  const usable = Object.fromEntries(
    Object.entries(style).filter(([k]) => PROPS[k as DesignKey].scope?.includes(scope)),
  );
  if (entry) editEntry(section, entry, (e) => void (e.style = usable));
  else editSection(section, (s) => void (s.style = usable));
}

const undoable = (text: string) => {
  const after = editor.get().doc;
  notify(text, {
    action: {
      label: 'Undo',
      run: () =>
        editor.get().doc === after ? undo() : notify('Later changes were made. Use Edit > Undo to step back.'),
    },
  });
};

const focusLater = (selector: string) =>
  requestAnimationFrame(() => document.querySelector<HTMLElement>(selector)?.focus());

export function addSection(type: SectionType): void {
  const section = newSection(type);
  edit((d) => d.sections.push(section));
  select({ section: section.id });
  focusLater(`[data-section="${section.id}"] .section-body :is(input, .rich)`);
}

export function duplicateSection(id: string): void {
  const source = findSection(doc()!, id);
  if (!source) return;
  const copy = copySection(source);
  copy.title = `${copy.title} copy`;
  edit((d) => d.sections.splice(d.sections.findIndex((s) => s.id === id) + 1, 0, copy));
  select({ section: copy.id });
}

export function deleteSection(id: string): void {
  const s = findSection(doc()!, id);
  if (!s) return;
  edit((d) => {
    d.sections = d.sections.filter((x) => x.id !== id);
  });
  select(null);
  undoable(`"${s.title || sectionSpec(s.type).label}" deleted.`);
}

export const moveSection = (from: number, to: number): void => edit((d) => move(d.sections, from, to));

export function addEntry(section: string): void {
  const entry = newEntry();
  editSection(section, (s) => {
    s.mode = 'entries';
    s.entries.push(entry);
  });
  select({ section, entry: entry.id });
  focusLater(`[data-entry-row="${entry.id}"] .entry-body input`);
}

const insertAfter = (section: string, after: string | undefined, entry: Entry) => {
  editSection(section, (s) => {
    const at = s.entries.findIndex((e) => e.id === after);
    s.mode = 'entries';
    s.entries.splice(at < 0 ? s.entries.length : at + 1, 0, entry);
  });
  select({ section, entry: entry.id });
};

export function duplicateEntry(section: string, id: string): void {
  const source = findEntry(doc()!, section, id);
  if (source) insertAfter(section, id, copyEntry(source));
}

export function deleteEntry(section: string, id: string): void {
  const entry = findEntry(doc()!, section, id);
  if (!entry) return;
  editSection(section, (s) => {
    s.entries = s.entries.filter((e) => e.id !== id);
  });
  select({ section });
  undoable(`${entry.title ? `"${entry.title}"` : 'Entry'} deleted.`);
}

export function copyToClipboard(section: string, id: string): void {
  const entry = findEntry(doc()!, section, id);
  if (!entry) return;
  clipboard.set({ entry });
  notify('Entry copied.');
}

export function pasteEntry(section: string, after?: string): void {
  const { entry } = clipboard.get();
  if (entry) insertAfter(section, after, copyEntry(entry));
}

export const moveEntry = (section: string, from: number, to: number): void =>
  editSection(section, (s) => move(s.entries, from, to));

export const toggleSection = (id: string): void => editSection(id, (s) => void (s.visible = !s.visible));
export const toggleEntry = (section: string, id: string): void =>
  editEntry(section, id, (e) => void (e.visible = !e.visible));

/** Moves an entry to another section of the same document. */
export function moveEntryTo(from: string, id: string, to: string): void {
  edit((d) => {
    const source = findSection(d, from)!;
    const target = findSection(d, to)!;
    const at = source.entries.findIndex((e) => e.id === id);
    target.mode = 'entries';
    target.entries.push(...source.entries.splice(at, 1));
  });
  select({ section: to, entry: id });
}

export const sectionName = (s: Section): string => s.title || sectionSpec(s.type).label;

const CONTENT = [
  'title',
  'subtitle',
  'location',
  'start',
  'end',
  'current',
  'expected',
  'url',
  'level',
  'body',
  'fields',
] as const;

const same = (a: Entry, b: Entry) =>
  CONTENT.every((k) =>
    k === 'fields'
      ? JSON.stringify(a.fields.map((f) => [f.label, f.value])) ===
        JSON.stringify(b.fields.map((f) => [f.label, f.value]))
      : a[k] === b[k],
  );

/** The entry this one was copied from, when it still exists. */
export function sourceOf(entry: Entry, docs: ResumeDoc[]): { doc: ResumeDoc; entry: Entry; changed: boolean } | null {
  if (!entry.source) return null;
  const from = docs.find((d) => d.id === entry.source!.doc && !d.deleted);
  const original = from?.sections.flatMap((s) => s.entries).find((e) => e.id === entry.source!.entry);
  return from && original ? { doc: from, entry: original, changed: !same(entry, original) } : null;
}

/** Replaces an entry's content with its source. Visibility and styling stay as they are here. */
export function updateFromSource(section: string, id: string, original: Entry): void {
  const fresh = copyEntry(original);
  editEntry(section, id, (e) => Object.assign(e, Object.fromEntries(CONTENT.map((k) => [k, fresh[k]]))));
  undoable('Entry updated from its source.');
}
