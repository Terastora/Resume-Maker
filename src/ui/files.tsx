/** Choosing and importing files, used by the library, the editor menu and drag and drop. */
import { IMPORT_TYPES, importFile } from '../import';
import { app, errorText, notify, refreshLibrary, saveToLibrary, uniqueName } from '../state/app';
import { putPreset } from '../storage/documents';
import { openDialog } from './common/dialog';
import { ImportDialog } from './dialogs/ImportDialog';
import { openInEditor } from './router';

export function chooseFile(accept: string, onFile: (file: File) => void): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = accept;
  input.addEventListener('change', () => input.files?.[0] && onFile(input.files[0]), { once: true });
  input.click();
}

export async function importAndStore(file: File): Promise<void> {
  try {
    const result = await importFile(file, new Set(app.get().docs.map((d) => d.id)));
    for (const preset of result.presets) await putPreset(preset);
    if (result.presets.length) await refreshLibrary();
    if (result.draft || result.warnings.length) {
      openDialog(<ImportDialog file={file.name} result={result} />);
      return;
    }
    for (const doc of result.docs)
      await saveToLibrary(result.docs.length === 1 ? { ...doc, name: uniqueName(doc.name) } : doc);
    if (result.docs.length === 1 && !result.presets.length) openInEditor(result.docs[0]!.id);
    const parts = [
      result.docs.length && `${result.docs.length} ${result.docs.length === 1 ? 'document' : 'documents'}`,
      result.presets.length && `${result.presets.length} ${result.presets.length === 1 ? 'template' : 'templates'}`,
    ].filter(Boolean);
    notify(`Imported ${parts.join(' and ') || 'nothing: the file is empty'}.`);
  } catch (e) {
    notify(errorText(e), { kind: 'error' });
  }
}

export const chooseImport = (): void => chooseFile(IMPORT_TYPES, (f) => void importAndStore(f));
