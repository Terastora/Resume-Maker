import { useEffect, useState } from 'preact/hooks';
import { copyDoc } from '../../model/create';
import type { Snapshot } from '../../model/types';
import { errorText, notify, saveToLibrary, uniqueName } from '../../state/app';
import { editor, replaceDocument, snapshot, undo } from '../../state/editor';
import { listSnapshots, removeSnapshot } from '../../storage/documents';
import { Dialog, closeDialog } from '../common/dialog';
import { Thumbnail } from '../common/Thumbnail';
import { openInEditor } from '../router';
import { formatMoment } from '../time';

export function HistoryDialog() {
  const doc = editor.get().doc!;
  const [list, setList] = useState<Snapshot[] | null>(null);
  const [chosen, setChosen] = useState<Snapshot | null>(null);
  const [label, setLabel] = useState('');
  const load = () =>
    listSnapshots(doc.id).then(setList, (e: unknown) => {
      setList([]);
      notify(errorText(e), { kind: 'error' });
    });
  useEffect(() => void load(), []); // eslint-disable-line react-hooks/exhaustive-deps -- loaded once per opening

  const restore = async (s: Snapshot) => {
    // Kept first, so going back never loses the present state.
    if (!(await snapshot('Before restoring', true))) return;
    replaceDocument(s.doc);
    closeDialog();
    notify(`Version from ${formatMoment(s.created)} restored.`, { action: { label: 'Undo', run: undo } });
  };

  return (
    <Dialog wide title="Version history">
      <form
        class="inline-fields"
        onSubmit={(e) => {
          e.preventDefault();
          void snapshot(label.trim() || 'Saved version', false).then(() => {
            setLabel('');
            return load();
          });
        }}
      >
        <div class="field">
          <label for="version-name">Save the current state as a version</label>
          <input
            id="version-name"
            class="input"
            value={label}
            placeholder="Name, for example: Sent to Northwind"
            onInput={(e) => setLabel(e.currentTarget.value)}
          />
        </div>
        <button type="submit" class="btn">
          Save version
        </button>
      </form>
      <p class="small muted">
        A version is also kept automatically about every ten minutes of editing. The newest 15 automatic versions are
        kept.
      </p>
      {list?.length === 0 && <p>No versions yet.</p>}
      <div style={{ display: 'grid', gridTemplateColumns: chosen ? 'minmax(0,1fr) 220px' : '1fr', gap: '24px' }}>
        <div>
          {list?.map((s) => (
            <div class="history-row" key={s.id}>
              <div>
                <button type="button" class="btn link" aria-pressed={chosen?.id === s.id} onClick={() => setChosen(s)}>
                  {s.label}
                </button>
                <div class="small muted">{formatMoment(s.created)}</div>
              </div>
              <button type="button" class="btn" onClick={() => void restore(s)}>
                Restore
              </button>
              <button
                type="button"
                class="btn quiet"
                aria-label={`Delete version ${s.label}`}
                onClick={() => void removeSnapshot(s.id).then(load)}
              >
                Delete
              </button>
            </div>
          ))}
        </div>
        {chosen && (
          <div>
            <Thumbnail doc={chosen.doc} />
            <button
              type="button"
              class="btn"
              style={{ width: '100%', marginTop: '8px' }}
              onClick={() => {
                const copy = copyDoc(chosen.doc, { name: uniqueName(`${doc.name} (${chosen.label})`), kind: 'resume' });
                void saveToLibrary(copy).then(() => {
                  closeDialog();
                  openInEditor(copy.id);
                });
              }}
            >
              Open as a separate copy
            </button>
          </div>
        )}
      </div>
    </Dialog>
  );
}
