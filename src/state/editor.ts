/** State of the open document: content, undo history, selection and saving. */
import { clone } from '../model/create';
import type { Entry, ResumeDoc, Section } from '../model/types';
import { addSnapshot, getDoc, putDoc } from '../storage/documents';
import { app, errorText, notify } from './app';
import { createStore } from './store';

export type SaveState = 'saved' | 'pending' | 'saving' | 'failed';

export interface Selection {
  /** A section id, or 'header' for personal details. */
  section: string;
  entry?: string;
}

interface EditorState {
  doc: ResumeDoc | null;
  save: SaveState;
  saveError: string;
  selection: Selection | null;
  past: ResumeDoc[];
  future: ResumeDoc[];
  /** Incremented when content is replaced from outside a field, so fields reload their text. */
  revision: number;
}

export const editor = createStore<EditorState>({
  doc: null,
  save: 'saved',
  saveError: '',
  selection: null,
  past: [],
  future: [],
  revision: 0,
});

const MAX_UNDO = 200;
const SAVE_DELAY_MS = 500;
/** Consecutive changes to the same field within this time become one undo step. */
const MERGE_MS = 1200;
const SNAPSHOT_INTERVAL_MS = 10 * 60_000;

let saveTimer: ReturnType<typeof setTimeout> | undefined;
let lastStored = 0;
let lastSnapshot = 0;
let lastEdit = { key: '', at: 0 };
/** Serialises writes, so a slow save cannot finish after a newer one. */
let saving: Promise<void> = Promise.resolve();

export async function openDocument(id: string): Promise<boolean> {
  await closeDocument();
  const doc = app.get().storageError ? app.get().docs.find((d) => d.id === id) : await getDoc(id);
  if (!doc || doc.deleted) return false;
  lastStored = doc.updated;
  lastSnapshot = 0;
  lastEdit = { key: '', at: 0 };
  editor.set({
    doc,
    save: 'saved',
    saveError: '',
    selection: null,
    past: [],
    future: [],
    revision: editor.get().revision + 1,
  });
  return true;
}

export async function closeDocument(): Promise<void> {
  if (!editor.get().doc) return;
  await flush();
  editor.set({ doc: null, selection: null, past: [], future: [] });
}

/**
 * Changes the open document. `key` identifies the field being edited so typing merges into one
 * undo step; leave it out for discrete actions.
 */
export function edit(change: (draft: ResumeDoc) => void, key = ''): void {
  const { doc, past } = editor.get();
  if (!doc) return;
  const draft = clone(doc);
  change(draft);
  const now = Date.now();
  const merge = !!key && key === lastEdit.key && now - lastEdit.at < MERGE_MS && past.length > 0;
  lastEdit = { key, at: now };
  if (now - lastSnapshot > SNAPSHOT_INTERVAL_MS) {
    lastSnapshot = now;
    void snapshot('Automatic', true, doc);
  }
  commit(draft, merge ? past : [...past.slice(-MAX_UNDO + 1), doc], []);
}

function commit(doc: ResumeDoc, past: ResumeDoc[], future: ResumeDoc[], replaced = false): void {
  const { revision } = editor.get();
  const next = { ...doc, updated: Math.max(Date.now(), lastStored + 1) };
  editor.set({ doc: next, past, future, save: 'pending', ...(replaced && { revision: revision + 1 }) });
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => void flush(), SAVE_DELAY_MS);
}

/** Replaces the whole document as one undoable step. */
export function replaceDocument(doc: ResumeDoc): void {
  const { doc: current, past } = editor.get();
  if (!current) return;
  lastEdit = { key: '', at: 0 };
  commit({ ...doc, id: current.id, kind: current.kind, created: current.created }, [...past, current], [], true);
}

export function undo(): void {
  const { doc, past, future } = editor.get();
  const previous = past.at(-1);
  if (!doc || !previous) return;
  lastEdit = { key: '', at: 0 };
  commit(previous, past.slice(0, -1), [doc, ...future], true);
}

export function redo(): void {
  const { doc, past, future } = editor.get();
  const [next, ...rest] = future;
  if (!doc || !next) return;
  lastEdit = { key: '', at: 0 };
  commit(next, [...past, doc], rest, true);
}

/** Writes pending changes now. */
export function flush(): Promise<void> {
  clearTimeout(saveTimer);
  saving = saving.then(async () => {
    const { doc, save } = editor.get();
    if (!doc || (save !== 'pending' && save !== 'failed')) return;
    editor.set({ save: 'saving' });
    try {
      const conflict = await putDoc(doc, lastStored);
      lastStored = doc.updated;
      const { docs } = app.get();
      app.set({ docs: docs.map((d) => (d.id === doc.id ? doc : d)) });
      // Further typing during the write leaves the state pending for the next one.
      if (editor.get().doc === doc) editor.set({ save: 'saved', saveError: '' });
      if (conflict) notify('This resume was also changed in another tab. That version is kept in version history.');
    } catch (e) {
      editor.set({ save: 'failed', saveError: errorText(e) });
    }
  });
  return saving;
}

export async function snapshot(label: string, auto: boolean, doc = editor.get().doc): Promise<boolean> {
  if (!doc) return false;
  try {
    await addSnapshot(doc, label, auto);
    return true;
  } catch (e) {
    notify(`The version could not be stored: ${errorText(e)}`, { kind: 'error' });
    return false;
  }
}

export const select = (selection: Selection | null): void => {
  const now = editor.get().selection;
  if (now?.section !== selection?.section || now?.entry !== selection?.entry) editor.set({ selection });
};

export const findSection = (doc: ResumeDoc, id?: string): Section | undefined => doc.sections.find((s) => s.id === id);

export const findEntry = (doc: ResumeDoc, section?: string, entry?: string): Entry | undefined =>
  findSection(doc, section)?.entries.find((e) => e.id === entry);

export const editSection = (id: string, change: (s: Section, doc: ResumeDoc) => void, key?: string): void =>
  edit(
    (d) => {
      const s = findSection(d, id);
      if (s) change(s, d);
    },
    key && `${id}:${key}`,
  );

export const editEntry = (section: string, id: string, change: (e: Entry) => void, key?: string): void =>
  edit(
    (d) => {
      const e = findEntry(d, section, id);
      if (e) change(e);
    },
    key && `${id}:${key}`,
  );

export function move<T>(list: T[], from: number, to: number): void {
  if (from === to || to < 0 || to >= list.length) return;
  list.splice(to, 0, ...list.splice(from, 1));
}

/** Saves when the page is hidden, the last moment at which a browser reliably runs code. */
export function installSaveGuards(): void {
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') void flush();
  });
  window.addEventListener('beforeunload', (e) => {
    const { save } = editor.get();
    if (save === 'saved') return;
    void flush();
    e.preventDefault();
  });
}
