import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.hoisted(() => {
  const data = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    clear: () => data.clear(),
  });
});

import { copyDoc } from '../../src/model/create';
import { sampleDoc } from '../../src/model/sample';
import { app, createVariant, duplicateDoc, profileOf, resumes, saveToLibrary, startApp } from '../../src/state/app';
import {
  edit,
  editEntry,
  editor,
  flush,
  move,
  openDocument,
  redo,
  replaceDocument,
  undo,
} from '../../src/state/editor';
import { createBackup, readBackup } from '../../src/storage/backup';
import { deleteDatabase, result, transact } from '../../src/storage/db';
import {
  addSnapshot,
  collectAssets,
  getDoc,
  listDocs,
  listSnapshots,
  putDoc,
  removeDoc,
} from '../../src/storage/documents';

const PHOTO = `data:image/png;base64,${'A'.repeat(400)}`;
const count = (store: 'assets' | 'snapshots') => transact([store], 'readonly', (s) => result<number>(s(store).count()));

beforeEach(() => {
  localStorage.clear();
  app.set({ docs: [], prefs: { ...app.get().prefs, legacyImported: false }, notices: [] });
});
afterEach(async () => {
  editor.set({ doc: null, save: 'saved' });
  await deleteDatabase();
});

describe('storage', () => {
  it('stores a shared photograph once and removes it when unused', async () => {
    const doc = sampleDoc({ photo: { src: PHOTO, x: 0.5, y: 0.5, zoom: 1 } });
    const copy = copyDoc(doc, { name: 'copy' });
    await putDoc(doc);
    await putDoc(copy);
    await addSnapshot(doc, 'v', false);
    expect(await count('assets')).toBe(1);
    expect((await getDoc(doc.id))!.photo!.src).toBe(PHOTO);
    await removeDoc(doc.id);
    expect(await count('snapshots')).toBe(0);
    expect((await getDoc(copy.id))!.photo!.src).toBe(PHOTO);
    await removeDoc(copy.id);
    expect(await count('assets')).toBe(0);
  });

  it('keeps the other version when two tabs change one document', async () => {
    const doc = sampleDoc({ updated: 1000 });
    await putDoc(doc);
    await putDoc({ ...doc, name: 'other tab', updated: 2000 });
    expect(await putDoc({ ...doc, name: 'this tab', updated: 3000 }, 1000)).toBe(true);
    expect((await getDoc(doc.id))!.name).toBe('this tab');
    expect((await listSnapshots(doc.id)).map((s) => s.doc.name)).toEqual(['other tab']);
  });

  it('limits automatic history but keeps named versions', async () => {
    const doc = sampleDoc();
    await addSnapshot(doc, 'named', false);
    for (let i = 0; i < 20; i++) await addSnapshot(doc, 'auto', true);
    const list = await listSnapshots(doc.id);
    expect(list.filter((s) => s.auto)).toHaveLength(15);
    expect(list.some((s) => s.label === 'named')).toBe(true);
  });

  it('skips damaged records instead of failing', async () => {
    await putDoc(sampleDoc());
    await transact(['docs'], 'readwrite', (s) => void s('docs').put({ id: 'bad', nonsense: true }));
    expect(await listDocs()).toMatchObject({ damaged: 1, docs: [{ name: 'Example resume' }] });
    await collectAssets();
  });
});

describe('first start', () => {
  it('adopts the resume saved by the original application once and leaves it in place', async () => {
    const old = JSON.stringify({ v: 5, personal: { name: 'Alex' } });
    localStorage.setItem('venice_resume_studio_v1', old);
    await startApp();
    await startApp();
    expect(resumes(app.get().docs).map((d) => d.personal.name)).toEqual(['Alex']);
    expect(localStorage.getItem('venice_resume_studio_v1')).toBe(old);
  });
});

describe('editing', () => {
  const open = async () => {
    const doc = sampleDoc();
    await putDoc(doc);
    await openDocument(doc.id);
    return doc;
  };

  it('undoes, redoes and merges typing', async () => {
    await open();
    edit((d) => void (d.personal.name = 'A'), 'name');
    edit((d) => void (d.personal.name = 'AB'), 'name');
    edit((d) => void (d.personal.headline = 'H'), 'headline');
    expect(editor.get().past).toHaveLength(2);
    undo();
    undo();
    expect(editor.get().doc!.personal.name).toBe('Maren Okafor');
    redo();
    expect(editor.get().doc!.personal).toMatchObject({ name: 'AB', headline: 'Software engineer, data products' });
    edit((d) => void (d.personal.name = 'C'));
    expect(editor.get().future).toEqual([]);
  });

  it('saves changes and reopens them', async () => {
    const doc = await open();
    edit((d) => void (d.personal.name = 'Saved'));
    expect(editor.get().save).toBe('pending');
    await flush();
    expect(editor.get().save).toBe('saved');
    expect((await getDoc(doc.id))!.personal.name).toBe('Saved');
  });

  it('keeps entry settings with their entry when reordering', async () => {
    const doc = await open();
    const s = doc.sections[1]!;
    const [a, b] = s.entries;
    editEntry(s.id, a!.id, (e) => void (e.style.bullet = 'dash'));
    edit((d) => move(d.sections[1]!.entries, 0, 1));
    const after = editor.get().doc!.sections[1]!.entries;
    expect(after.map((e) => [e.id, e.style.bullet])).toEqual([
      [b!.id, undefined],
      [a!.id, 'dash'],
    ]);
  });

  it('keeps its identity when content is replaced', async () => {
    const doc = await open();
    replaceDocument(sampleDoc({ name: 'restored' }));
    expect(editor.get().doc).toMatchObject({ id: doc.id, name: 'restored' });
    undo();
    expect(editor.get().doc!.name).toBe(doc.name);
  });
});

describe('library', () => {
  it('creates independent copies and linked variants', async () => {
    const doc = sampleDoc();
    await saveToLibrary(doc);
    const copy = await duplicateDoc(doc);
    const variant = await createVariant(doc, 'QA', 'Tester');
    expect(copy.sections[1]!.entries[0]!.source).toBeUndefined();
    expect(variant.sections[1]!.entries[0]!.source).toEqual({ doc: doc.id, entry: doc.sections[1]!.entries[0]!.id });
    variant.sections[1]!.entries[0]!.title = 'changed';
    expect(doc.sections[1]!.entries[0]!.title).toBe('Senior Software Engineer');
    expect((await listDocs()).docs).toHaveLength(3);
  });

  it('restores backups without overwriting', () => {
    const doc = sampleDoc();
    const profile = sampleDoc({ kind: 'profile' });
    const raw = JSON.parse(JSON.stringify(createBackup([doc, profile, { bad: 1 } as never], []))) as Record<
      string,
      unknown
    >;
    const fresh = readBackup(raw, new Set());
    expect(fresh.results.map((r) => r.doc.id)).toEqual([doc.id, profile.id]);
    expect(fresh.skipped).toBe(1);
    expect(profileOf(fresh.results.map((r) => r.doc))!.id).toBe(profile.id);
    const again = readBackup(raw, new Set([doc.id, profile.id]));
    expect(again.results.every((r) => ![doc.id, profile.id].includes(r.doc.id) && r.doc.kind === 'resume')).toBe(true);
  });
});
