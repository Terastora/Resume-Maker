/**
 * Saved documents, version history and custom templates.
 *
 * Photographs are stored once in `assets` under a content hash, so copies and history entries of a
 * document do not repeat them.
 */
import { uid } from '../model/create';
import { validateDesign } from '../model/design';
import { migrate } from '../model/migrate';
import type { ResumeDoc, Snapshot, TemplatePreset } from '../model/types';
import { result, transact } from './db';

const ASSET = 'asset:';
/** Automatic history entries kept per document. Named versions are never removed automatically. */
const MAX_AUTO_SNAPSHOTS = 15;

interface Asset {
  id: string;
  data: string;
}

async function hash(data: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(data));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const hashes = new Map<string, string>();

/** Separates the photograph from a document. */
async function pack(doc: ResumeDoc): Promise<{ doc: ResumeDoc; asset?: Asset }> {
  if (!doc.photo) return { doc };
  const { src } = doc.photo;
  let id = hashes.get(src);
  if (!id) {
    id = await hash(src);
    hashes.clear();
    hashes.set(src, id);
  }
  return { doc: { ...doc, photo: { ...doc.photo, src: ASSET + id } }, asset: { id, data: src } };
}

/** Restores the photograph and validates, so a damaged record cannot break the editor. */
function unpack(raw: ResumeDoc, assets: Map<string, string>): ResumeDoc {
  const src = raw.photo?.src;
  const photo =
    raw.photo && src?.startsWith(ASSET) ? { ...raw.photo, src: assets.get(src.slice(ASSET.length)) ?? '' } : raw.photo;
  return migrate({ ...raw, photo }).doc;
}

const assetMap = (all: Asset[]) => new Map(all.map((a) => [a.id, a.data]));

export async function listDocs(): Promise<{ docs: ResumeDoc[]; damaged: number }> {
  const [raw, assets] = await transact(['docs', 'assets'], 'readonly', (s) =>
    Promise.all([result<ResumeDoc[]>(s('docs').getAll()), result<Asset[]>(s('assets').getAll())]),
  );
  const map = assetMap(assets);
  let damaged = 0;
  const docs = raw.flatMap((r) => {
    try {
      return [unpack(r, map)];
    } catch {
      damaged++;
      return [];
    }
  });
  return { docs, damaged };
}

export async function getDoc(id: string): Promise<ResumeDoc | undefined> {
  const [raw, assets] = await transact(['docs', 'assets'], 'readonly', (s) =>
    Promise.all([result<ResumeDoc | undefined>(s('docs').get(id)), result<Asset[]>(s('assets').getAll())]),
  );
  return raw && unpack(raw, assetMap(assets));
}

/**
 * Saves a document. When `lastSeen` is given and the stored copy is newer (edited in another tab),
 * the stored copy is moved to version history before it is replaced. Returns true in that case.
 */
export async function putDoc(doc: ResumeDoc, lastSeen?: number): Promise<boolean> {
  const packed = await pack(doc);
  return transact(['docs', 'assets', 'snapshots'], 'readwrite', async (s) => {
    const stored = lastSeen === undefined ? undefined : await result<ResumeDoc | undefined>(s('docs').get(doc.id));
    const conflict = !!stored && stored.updated > lastSeen!;
    if (conflict) {
      const snapshot: Snapshot = {
        id: uid(),
        docId: doc.id,
        label: 'Changed in another tab',
        auto: false,
        created: Date.now(),
        doc: stored,
      };
      s('snapshots').put(snapshot);
    }
    if (packed.asset) s('assets').put(packed.asset);
    s('docs').put(packed.doc);
    return conflict;
  });
}

/** Removes a document permanently, together with its history. */
export async function removeDoc(id: string): Promise<void> {
  await transact(['docs', 'snapshots'], 'readwrite', async (s) => {
    s('docs').delete(id);
    for (const key of await result<string[]>(s('snapshots').index('docId').getAllKeys(id))) s('snapshots').delete(key);
  });
  await collectAssets();
}

/** Deletes photographs that no document or history entry refers to. */
export async function collectAssets(): Promise<void> {
  await transact(['docs', 'snapshots', 'assets'], 'readwrite', async (s) => {
    const [docs, snapshots, keys] = await Promise.all([
      result<ResumeDoc[]>(s('docs').getAll()),
      result<Snapshot[]>(s('snapshots').getAll()),
      result<string[]>(s('assets').getAllKeys()),
    ]);
    const used = new Set([...docs, ...snapshots.map((x) => x.doc)].map((d) => d.photo?.src.slice(ASSET.length)));
    for (const key of keys) if (!used.has(key)) s('assets').delete(key);
  });
}

/* ---------- version history ---------- */

export async function addSnapshot(doc: ResumeDoc, label: string, auto: boolean): Promise<void> {
  const packed = await pack(doc);
  await transact(['snapshots', 'assets'], 'readwrite', async (s) => {
    if (packed.asset) s('assets').put(packed.asset);
    s('snapshots').put({
      id: uid(),
      docId: doc.id,
      label,
      auto,
      created: Date.now(),
      doc: packed.doc,
    } satisfies Snapshot);
    const all = await result<Snapshot[]>(s('snapshots').index('docId').getAll(doc.id));
    const old = all
      .filter((x) => x.auto)
      .sort((a, b) => b.created - a.created)
      .slice(MAX_AUTO_SNAPSHOTS);
    for (const x of old) s('snapshots').delete(x.id);
  });
}

export async function listSnapshots(docId: string): Promise<Snapshot[]> {
  const [raw, assets] = await transact(['snapshots', 'assets'], 'readonly', (s) =>
    Promise.all([
      result<Snapshot[]>(s('snapshots').index('docId').getAll(docId)),
      result<Asset[]>(s('assets').getAll()),
    ]),
  );
  const map = assetMap(assets);
  return raw.map((x) => ({ ...x, doc: unpack(x.doc, map) })).sort((a, b) => b.created - a.created);
}

export const removeSnapshot = (id: string): Promise<void> =>
  transact(['snapshots'], 'readwrite', (s) => void s('snapshots').delete(id));

/* ---------- custom templates ---------- */

export const listPresets = async (): Promise<TemplatePreset[]> =>
  (await transact(['presets'], 'readonly', (s) => result<TemplatePreset[]>(s('presets').getAll())))
    .map((p) => ({ ...p, design: validateDesign(p.design) }))
    .sort((a, b) => a.name.localeCompare(b.name));

export const putPreset = (preset: TemplatePreset): Promise<void> =>
  transact(['presets'], 'readwrite', (s) => void s('presets').put(preset));

export const removePreset = (id: string): Promise<void> =>
  transact(['presets'], 'readwrite', (s) => void s('presets').delete(id));

/* ---------- removal ---------- */

export const LEGACY_KEY = 'venice_resume_studio_v1';

/** Removes everything the application stores in this browser, including data from version 1. */
export async function deleteAllData(): Promise<void> {
  await transact(['docs', 'snapshots', 'assets', 'presets'], 'readwrite', (s) => {
    for (const name of ['docs', 'snapshots', 'assets', 'presets'] as const) s(name).clear();
  });
  localStorage.removeItem(LEGACY_KEY);
}
