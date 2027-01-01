import { copyDoc, uid } from '../model/create';
import { validateDesign } from '../model/design';
import { ImportError, migrate, type MigrationResult } from '../model/migrate';
import { SCHEMA_VERSION, type ResumeDoc, type TemplatePreset } from '../model/types';

export interface Backup {
  app: 'resume-studio-backup';
  version: number;
  created: string;
  docs: ResumeDoc[];
  presets: TemplatePreset[];
}

export const createBackup = (docs: ResumeDoc[], presets: TemplatePreset[]): Backup => ({
  app: 'resume-studio-backup',
  version: SCHEMA_VERSION,
  created: new Date().toISOString(),
  docs,
  presets,
});

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

export const isBackup = (v: unknown): v is Record<string, unknown> => isObj(v) && v.app === 'resume-studio-backup';

export function readPreset(raw: unknown): TemplatePreset {
  if (!isObj(raw)) throw new ImportError('This file does not contain a template.');
  return {
    id: uid(),
    name: (typeof raw.name === 'string' && raw.name.trim().slice(0, 100)) || 'Imported template',
    base: typeof raw.base === 'string' ? raw.base.slice(0, 64) : 'minimal',
    design: validateDesign(raw.design),
    updated: Date.now(),
  };
}

/**
 * Reads a backup. Documents whose id is already in use are added as copies, so restoring never
 * overwrites current work.
 */
export function readBackup(
  raw: Record<string, unknown>,
  existing: Set<string>,
): { results: MigrationResult[]; presets: TemplatePreset[]; skipped: number } {
  let skipped = 0;
  const results = (Array.isArray(raw.docs) ? raw.docs : []).flatMap((d): MigrationResult[] => {
    try {
      const r = migrate(d);
      if (!existing.has(r.doc.id)) return [r];
      // Only one profile may exist, so a second one is restored as a resume.
      return [{ ...r, doc: copyDoc(r.doc, { name: `${r.doc.name} (restored)`, kind: 'resume' }) }];
    } catch {
      skipped++;
      return [];
    }
  });
  const presets = (Array.isArray(raw.presets) ? raw.presets : []).flatMap((p) => {
    try {
      return [readPreset(p)];
    } catch {
      skipped++;
      return [];
    }
  });
  return { results, presets, skipped };
}
