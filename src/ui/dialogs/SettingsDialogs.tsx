import { useEffect, useState } from 'preact/hooks';
import { download } from '../../export/files';
import { app, errorText, notify, refreshLibrary, resumes, setPrefs } from '../../state/app';
import { closeDocument } from '../../state/editor';
import { useStore } from '../../state/store';
import { createBackup } from '../../storage/backup';
import { deleteAllData } from '../../storage/documents';
import { DEFAULT_PREFS } from '../../storage/prefs';
import { Check, Segmented } from '../common/controls';
import { Dialog, closeDialog, confirmAction } from '../common/dialog';
import { chooseImport } from '../files';
import { openLibrary } from '../router';
import { SHORTCUTS } from '../shortcuts';

export const restoreLayout = (): void => {
  const { leftWidth, rightWidth, leftOpen, rightOpen, zoom } = DEFAULT_PREFS;
  setPrefs({ leftWidth, rightWidth, leftOpen, rightOpen, zoom });
};

const done = (
  <button type="button" class="btn primary" onClick={closeDialog}>
    Done
  </button>
);

export function PreferencesDialog() {
  const prefs = useStore(app, (s) => s.prefs);
  return (
    <Dialog title="Preferences" footer={done}>
      <div class="field">
        <span class="label">Appearance</span>
        <div>
          <Segmented
            label="Appearance"
            value={prefs.theme}
            options={[
              ['system', 'System'],
              ['light', 'Light'],
              ['dark', 'Dark'],
            ]}
            onChange={(theme) => setPrefs({ theme })}
          />
        </div>
        <span class="hint">Affects the interface only, never the resume.</span>
      </div>
      <div class="field">
        <span class="label">Density</span>
        <div>
          <Segmented
            label="Density"
            value={prefs.density}
            options={[
              ['comfortable', 'Comfortable'],
              ['compact', 'Compact'],
            ]}
            onChange={(density) => setPrefs({ density })}
          />
        </div>
      </div>
      <Check label="Show margins on the page" checked={prefs.guides} onChange={(guides) => setPrefs({ guides })} />
      <div>
        <button type="button" class="btn" onClick={restoreLayout}>
          Restore default panel layout
        </button>
      </div>
    </Dialog>
  );
}

const size = (bytes: number) =>
  bytes < 1_048_576 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1_048_576).toFixed(1)} MB`;

export function exportBackup(): void {
  const { docs, presets } = app.get();
  const day = new Date().toISOString().slice(0, 10);
  download(JSON.stringify(createBackup(docs, presets)), `resume-studio-backup-${day}.json`, 'application/json');
  notify(`Backup of ${docs.length} ${docs.length === 1 ? 'document' : 'documents'} created.`);
}

export function StorageDialog() {
  const docs = useStore(app, (s) => s.docs);
  const [usage, setUsage] = useState<number | null>(null);
  const [persisted, setPersisted] = useState<boolean | null>(null);
  useEffect(() => {
    void navigator.storage?.estimate?.().then((e) => setUsage(e.usage ?? null));
    void navigator.storage?.persisted?.().then(setPersisted);
  }, []);
  const remove = () =>
    confirmAction({
      title: 'Delete all local data',
      message: `This permanently removes ${docs.length} ${docs.length === 1 ? 'document' : 'documents'}, version history, custom templates, preferences and any resume left by the previous version from this browser. Files you exported are not affected. This cannot be undone.`,
      action: 'Delete everything',
      run: () =>
        // Closing first writes pending changes, so nothing is saved again after the deletion.
        void closeDocument()
          .then(deleteAllData)
          .then(
            async () => {
              closeDialog();
              openLibrary();
              setPrefs({ ...DEFAULT_PREFS, legacyImported: true });
              await refreshLibrary();
              notify('All local data was deleted.');
            },
            (e: unknown) => notify(errorText(e), { kind: 'error' }),
          ),
    });
  return (
    <Dialog title="Storage and backup" footer={done}>
      <p>
        Your documents are stored in this browser, on this device. There is no account and nothing is uploaded. Clearing
        site data, using a private window or removing the browser also removes the documents, so keep a backup file
        somewhere safe.
      </p>
      <p class="small muted">
        {resumes(docs).length} resumes{usage !== null && `, about ${size(usage)} in use`}.{' '}
        {persisted === true && 'The browser has agreed not to clear this data automatically.'}
        {persisted === false && 'The browser may clear this data if the device runs out of space.'}
      </p>
      <div class="panel-actions">
        <button type="button" class="btn primary" onClick={exportBackup} disabled={!docs.length}>
          Export backup
        </button>
        <button type="button" class="btn" onClick={chooseImport}>
          Restore from backup
        </button>
        {persisted === false && (
          <button
            type="button"
            class="btn"
            onClick={() =>
              void navigator.storage.persist().then((ok) => {
                setPersisted(ok);
                if (!ok) notify('The browser declined. Installing or bookmarking the page can change its decision.');
              })
            }
          >
            Ask browser to keep data
          </button>
        )}
      </div>
      <p class="small muted">Restoring adds documents. It never replaces the ones you have.</p>
      <hr style={{ width: '100%', border: 0, borderTop: '1px solid var(--line)', margin: 0 }} />
      <div>
        <button type="button" class="btn danger" onClick={remove}>
          Delete all local data
        </button>
      </div>
    </Dialog>
  );
}

export function ShortcutsDialog() {
  return (
    <Dialog title="Keyboard shortcuts" footer={done}>
      {SHORTCUTS.map(([group, items]) => (
        <section key={group}>
          <h3 class="small muted" style={{ marginBottom: '8px' }}>
            {group}
          </h3>
          <dl class="shortcuts">
            {items.map(([label, keys]) => (
              <div key={label} style={{ display: 'contents' }}>
                <dt>{label}</dt>
                <dd>{keys}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </Dialog>
  );
}
