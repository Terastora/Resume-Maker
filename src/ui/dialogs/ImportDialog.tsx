import { TriangleAlert } from 'lucide-preact';
import { useState } from 'preact/hooks';
import type { Imported } from '../../import';
import { richText } from '../../model/rich';
import { SECTION_TYPES, sectionSpec, type SectionType } from '../../model/sections';
import type { Section } from '../../model/types';
import { errorText, notify, saveToLibrary, uniqueName } from '../../state/app';
import { CancelButton, Dialog, closeDialog } from '../common/dialog';
import { openInEditor } from '../router';

const preview = (s: Section): string => {
  const text =
    s.mode === 'text'
      ? richText(s.text)
      : s.entries.map((e) => [e.title, e.subtitle].filter(Boolean).join(', ') || richText(e.body)).join('; ');
  return text.length > 140 ? `${text.slice(0, 140)}…` : text;
};

/** Shows what was understood before anything is stored. */
export function ImportDialog({ file, result }: { file: string; result: Imported }) {
  const [docs, setDocs] = useState(result.docs);
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const only = docs.length === 1 ? docs[0]! : null;

  const store = async () => {
    try {
      for (const doc of docs) {
        await saveToLibrary({
          ...doc,
          name: uniqueName(doc.name),
          sections: doc.sections.filter((s) => !skipped.has(s.id)),
        });
      }
      closeDialog();
      if (only) openInEditor(only.id);
      else notify(`Imported ${docs.length} documents.`);
    } catch (e) {
      notify(errorText(e), { kind: 'error' });
    }
  };

  const setType = (id: string, type: SectionType) =>
    setDocs(docs.map((d) => ({ ...d, sections: d.sections.map((s) => (s.id === id ? { ...s, type } : s)) })));

  return (
    <Dialog
      wide
      title={result.draft ? 'Review imported draft' : 'Review import'}
      onSubmit={() => void store()}
      footer={
        <>
          <CancelButton />
          <button type="submit" class="btn primary" disabled={!docs.length}>
            {docs.length > 1 ? `Add ${docs.length} documents` : 'Add resume'}
          </button>
        </>
      }
    >
      {result.draft && (
        <p>
          The text of {file} was divided into sections automatically. Check the result here, then correct details in the
          editor. Nothing is saved until you add it.
        </p>
      )}
      {result.warnings.map((w) => (
        <div class="banner" key={w}>
          <TriangleAlert size={15} />
          <span>{w}</span>
        </div>
      ))}
      {only && (
        <>
          <p>
            <strong>{only.personal.name || 'No name found'}</strong>
            <br />
            <span class="muted">
              {[only.personal.email, only.personal.phone, only.personal.location].filter(Boolean).join(', ') ||
                'No contact details found'}
            </span>
          </p>
          <div class="choices">
            {only.sections.map((s) => (
              <div class="choice" key={s.id}>
                <input
                  type="checkbox"
                  aria-label={`Include ${s.title}`}
                  checked={!skipped.has(s.id)}
                  onChange={(e) => {
                    const next = new Set(skipped);
                    if (e.currentTarget.checked) next.delete(s.id);
                    else next.add(s.id);
                    setSkipped(next);
                  }}
                />
                <div style={{ flex: 1, minWidth: 0 }}>
                  <strong>{s.title}</strong>
                  <span class="small muted">{preview(s) || 'Empty'}</span>
                </div>
                {result.draft && (
                  <select
                    class="input"
                    style={{ width: '170px', flex: 'none' }}
                    aria-label={`Type of ${s.title}`}
                    value={s.type}
                    onChange={(e) => setType(s.id, e.currentTarget.value as SectionType)}
                  >
                    {SECTION_TYPES.map((t) => (
                      <option key={t} value={t}>
                        {sectionSpec(t).label}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </Dialog>
  );
}
