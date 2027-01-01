/** Application-wide state: library, custom templates, preferences and notices. */
import { copyDoc } from '../model/create';
import { migrate } from '../model/migrate';
import type { ResumeDoc, TemplatePreset } from '../model/types';
import { LEGACY_KEY, collectAssets, listDocs, listPresets, putDoc } from '../storage/documents';
import { loadPrefs, savePrefs, type Prefs } from '../storage/prefs';
import { createStore } from './store';

export interface Notice {
  id: number;
  text: string;
  kind: 'info' | 'error';
  action?: { label: string; run: () => void };
}

interface AppState {
  docs: ResumeDoc[];
  presets: TemplatePreset[];
  ready: boolean;
  /** Set when browser storage cannot be used at all. */
  storageError: string | null;
  prefs: Prefs;
  notices: Notice[];
}

export const app = createStore<AppState>({
  docs: [],
  presets: [],
  ready: false,
  storageError: null,
  prefs: loadPrefs(),
  notices: [],
});

export function setPrefs(patch: Partial<Prefs>): void {
  const prefs = { ...app.get().prefs, ...patch };
  app.set({ prefs });
  savePrefs(prefs);
}

let noticeId = 0;
const NOTICE_MS = 5000;
const NOTICE_ACTION_MS = 9000;

export function notify(
  text: string,
  options: Pick<Notice, 'action'> & { kind?: Notice['kind']; sticky?: boolean } = {},
): void {
  const notice: Notice = {
    id: ++noticeId,
    text,
    kind: options.kind ?? 'info',
    ...(options.action && { action: options.action }),
  };
  app.set({ notices: [...app.get().notices.slice(-2), notice] });
  // Errors stay until dismissed so they cannot be missed.
  if (notice.kind !== 'error' && !options.sticky)
    setTimeout(() => dismiss(notice.id), notice.action ? NOTICE_ACTION_MS : NOTICE_MS);
}

export const dismiss = (id: number): void => app.set({ notices: app.get().notices.filter((n) => n.id !== id) });

export const errorText = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export async function refreshLibrary(): Promise<void> {
  const [{ docs, damaged }, presets] = await Promise.all([listDocs(), listPresets()]);
  app.set({ docs, presets, ready: true });
  if (damaged) notify(`${damaged} saved document(s) could not be read.`, { kind: 'error' });
}

/** Opens the resume left in localStorage by version 1 once. The original entry is not touched. */
async function importLegacyStorage(): Promise<void> {
  if (app.get().prefs.legacyImported) return;
  const raw = localStorage.getItem(LEGACY_KEY);
  if (raw) {
    const { doc } = migrate(JSON.parse(raw));
    await putDoc(doc);
    notify('Your resume from the previous version has been added.');
  }
  setPrefs({ legacyImported: true });
}

export async function startApp(): Promise<void> {
  try {
    await importLegacyStorage().catch((e: unknown) => {
      notify(`The resume from the previous version could not be opened: ${errorText(e)}`, { kind: 'error' });
    });
    await refreshLibrary();
  } catch (e) {
    app.set({ ready: true, storageError: errorText(e) });
    return;
  }
  void collectAssets().catch((e: unknown) => console.warn('Unused photographs were not removed.', e));
}

/* ---------- library operations ---------- */

/** Saves a document that is not open in the editor and updates the library. */
export async function saveToLibrary(doc: ResumeDoc): Promise<void> {
  await putDoc(doc);
  const docs = app.get().docs;
  app.set({ docs: docs.some((d) => d.id === doc.id) ? docs.map((d) => (d.id === doc.id ? doc : d)) : [...docs, doc] });
}

export const resumes = (docs: ResumeDoc[]): ResumeDoc[] => docs.filter((d) => d.kind === 'resume' && !d.deleted);
export const profileOf = (docs: ResumeDoc[]): ResumeDoc | undefined =>
  docs.find((d) => d.kind === 'profile' && !d.deleted);

export function uniqueName(base: string): string {
  const names = new Set(resumes(app.get().docs).map((d) => d.name));
  if (!names.has(base)) return base;
  let n = 2;
  while (names.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

export async function duplicateDoc(doc: ResumeDoc): Promise<ResumeDoc> {
  const copy = copyDoc(doc, { name: uniqueName(`${doc.name} copy`), kind: 'resume' });
  await saveToLibrary(copy);
  return copy;
}

/** A variant remembers its origin and the source of each entry; content is otherwise independent. */
export async function createVariant(doc: ResumeDoc, name: string, targetRole: string): Promise<ResumeDoc> {
  const copy = copyDoc(doc, { name: uniqueName(name), targetRole, variantOf: doc.id, kind: 'resume' }, true);
  await saveToLibrary(copy);
  return copy;
}

export async function trashDoc(doc: ResumeDoc): Promise<void> {
  await saveToLibrary({ ...doc, deleted: Date.now() });
  notify(`"${doc.name}" moved to trash.`, { action: { label: 'Undo', run: () => void restoreDoc(doc) } });
}

export async function restoreDoc(doc: ResumeDoc): Promise<void> {
  const { deleted: _, ...rest } = doc;
  await saveToLibrary(rest);
}
