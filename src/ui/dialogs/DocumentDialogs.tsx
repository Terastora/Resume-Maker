import { useState } from 'preact/hooks';
import type { ResumeDoc } from '../../model/types';
import { app, createVariant, errorText, notify, resumes } from '../../state/app';
import { edit, editor, flush } from '../../state/editor';
import { useStore } from '../../state/store';
import { Field, TextField } from '../common/controls';
import { CancelButton, Dialog, closeDialog } from '../common/dialog';
import { openInEditor } from '../router';

const LANGUAGES: [string, string][] = [
  ['en', 'English'],
  ['en-GB', 'English (United Kingdom)'],
  ['de', 'German'],
  ['fr', 'French'],
  ['es', 'Spanish'],
  ['it', 'Italian'],
  ['pt', 'Portuguese'],
  ['nl', 'Dutch'],
  ['pl', 'Polish'],
  ['sv', 'Swedish'],
  ['da', 'Danish'],
  ['nb', 'Norwegian'],
  ['fi', 'Finnish'],
  ['cs', 'Czech'],
  ['tr', 'Turkish'],
  ['el', 'Greek'],
  ['ru', 'Russian'],
  ['uk', 'Ukrainian'],
  ['vi', 'Vietnamese'],
  ['ja', 'Japanese'],
  ['ko', 'Korean'],
  ['zh-Hans', 'Chinese (Simplified)'],
  ['ar', 'Arabic'],
  ['he', 'Hebrew'],
];

export function DocumentSettingsDialog() {
  const doc = useStore(editor, (s) => s.doc)!;
  const docs = useStore(app, (s) => s.docs);
  const folders = [...new Set(resumes(docs).map((d) => d.folder))].filter(Boolean).sort();
  const origin = docs.find((d) => d.id === doc.variantOf);
  return (
    <Dialog
      title="Document settings"
      footer={
        <button type="button" class="btn primary" onClick={closeDialog}>
          Done
        </button>
      }
    >
      <TextField
        label="Name"
        value={doc.name}
        maxLength={200}
        onInput={(v) => edit((d) => void (d.name = v), 'name')}
        hint="Used in your library. It does not appear on the resume."
      />
      <TextField
        label="Target role"
        value={doc.targetRole}
        placeholder="For example: Product designer"
        onInput={(v) => edit((d) => void (d.targetRole = v), 'targetRole')}
        hint="For your own reference and the suggested file name."
      />
      <TextField
        label="Folder"
        value={doc.folder}
        list="folders"
        placeholder="None"
        onInput={(v) => edit((d) => void (d.folder = v), 'folder')}
      />
      <datalist id="folders">
        {folders.map((f) => (
          <option key={f} value={f} />
        ))}
      </datalist>
      <Field label="Document language" hint="Used for month names, hyphenation and screen readers.">
        {(id) => (
          <select
            id={id}
            class="input"
            value={doc.lang}
            onChange={(e) => {
              const lang = e.currentTarget.value;
              edit((d) => {
                d.lang = lang;
                // Arabic and Hebrew read from right to left; other languages return to the template's direction.
                if (/^(ar|he)/.test(lang)) d.design.direction = 'rtl';
                else delete d.design.direction;
              });
            }}
          >
            {!LANGUAGES.some(([v]) => v === doc.lang) && <option value={doc.lang}>{doc.lang}</option>}
            {LANGUAGES.map(([v, label]) => (
              <option key={v} value={v}>
                {label}
              </option>
            ))}
          </select>
        )}
      </Field>
      {origin && <p class="small muted">Variant of "{origin.name}". Both documents are edited separately.</p>}
    </Dialog>
  );
}

export function VariantDialog({ doc }: { doc: ResumeDoc }) {
  const [role, setRole] = useState('');
  const [name, setName] = useState('');
  const fallback = role.trim() ? `${doc.name} - ${role.trim()}` : `${doc.name} variant`;
  return (
    <Dialog
      title="Create variant"
      onSubmit={() => {
        void (async () => {
          try {
            if (editor.get().doc?.id === doc.id) await flush();
            const copy = await createVariant(
              editor.get().doc?.id === doc.id ? editor.get().doc! : doc,
              name.trim() || fallback,
              role.trim(),
            );
            closeDialog();
            openInEditor(copy.id);
          } catch (e) {
            notify(errorText(e), { kind: 'error' });
          }
        })();
      }}
      footer={
        <>
          <CancelButton />
          <button type="submit" class="btn primary">
            Create variant
          </button>
        </>
      }
    >
      <p>
        Makes a copy of "{doc.name}" to adapt for a particular role. The original is not affected by changes in the
        variant, or the other way round.
      </p>
      <TextField label="Target role" value={role} onInput={setRole} placeholder="For example: Senior analyst" />
      <TextField label="Name" value={name} onInput={setName} placeholder={fallback} />
    </Dialog>
  );
}
