import { useMemo, useState } from 'preact/hooks';
import { clone, copyEntry, copySection } from '../../model/create';
import { richText } from '../../model/rich';
import { sectionSpec } from '../../model/sections';
import type { Entry } from '../../model/types';
import { app, notify, profileOf } from '../../state/app';
import { edit, editor, findSection } from '../../state/editor';
import { useStore } from '../../state/store';
import { Check, Field } from '../common/controls';
import { CancelButton, Dialog, closeDialog } from '../common/dialog';
import { sectionName } from '../editor/actions';

const entryName = (e: Entry) =>
  [e.title, e.subtitle].filter(Boolean).join(', ') || richText(e.body).slice(0, 60) || 'Untitled entry';

/** Copies chosen content from the profile or another resume. The source is never changed. */
export function InsertDialog({ target }: { target?: string }) {
  const docs = useStore(app, (s) => s.docs);
  const current = editor.get().doc!;
  const sources = docs
    .filter((d) => !d.deleted && d.id !== current.id)
    .sort((a, b) => Number(b.kind === 'profile') - Number(a.kind === 'profile') || b.updated - a.updated);
  const [sourceId, setSourceId] = useState((profileOf(sources) ?? sources[0])?.id ?? '');
  const source = sources.find((d) => d.id === sourceId);
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const targetSection = findSection(current, target);

  const present = useMemo(
    () => new Set(current.sections.flatMap((s) => s.entries.map((e) => e.source?.entry)).filter(Boolean)),
    [current],
  );
  const sections = (source?.sections ?? [])
    .filter((s) => (s.mode === 'entries' ? s.entries.length : s.text.trim() && !target))
    .sort((a, b) => Number(b.type === targetSection?.type) - Number(a.type === targetSection?.type));

  const toggle = (id: string, on: boolean) => {
    const next = new Set(chosen);
    if (on) next.add(id);
    else next.delete(id);
    setChosen(next);
  };

  const insert = () => {
    if (!source) return;
    const link = (entries: Entry[]) =>
      entries.map((e) => ({ ...copyEntry(e), source: { doc: source.id, entry: e.id } }));
    edit((d) => {
      if (chosen.has('personal')) d.personal = clone(source.personal);
      for (const s of sections) {
        if (s.mode === 'text') {
          if (chosen.has(s.id)) d.sections.push(copySection(s));
          continue;
        }
        const entries = link(s.entries.filter((e) => chosen.has(e.id)));
        if (!entries.length) continue;
        const into = findSection(d, target) ?? d.sections.find((x) => x.type === s.type && x.mode === 'entries');
        if (into) into.entries.push(...entries);
        else d.sections.push({ ...copySection(s), entries });
      }
    });
    closeDialog();
    notify(`Content copied from "${source.name}".`);
  };

  return (
    <Dialog
      title="Insert existing content"
      onSubmit={insert}
      footer={
        <>
          <CancelButton />
          <button type="submit" class="btn primary" disabled={!chosen.size}>
            {chosen.size ? `Insert ${chosen.size}` : 'Insert'}
          </button>
        </>
      }
    >
      {sources.length === 0 ? (
        <p>There is no profile or other resume to copy from yet.</p>
      ) : (
        <>
          <Field label="Copy from">
            {(id) => (
              <select
                id={id}
                class="input"
                value={sourceId}
                onChange={(e) => {
                  setSourceId(e.currentTarget.value);
                  setChosen(new Set());
                }}
              >
                {sources.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            )}
          </Field>
          <p class="small muted">
            Entries become independent copies. They remember their source, so you can replace one with a newer source
            version later, but nothing changes by itself.
          </p>
          {!target && source && (
            <Check
              label="Personal details (replaces the current ones)"
              checked={chosen.has('personal')}
              onChange={(on) => toggle('personal', on)}
            />
          )}
          {sections.length === 0 && <p class="muted">This document has no content to copy.</p>}
          {sections.map((s) => (
            <fieldset class="pick-section" key={s.id}>
              {s.mode === 'text' ? (
                <Check label={sectionName(s)} checked={chosen.has(s.id)} onChange={(on) => toggle(s.id, on)} />
              ) : (
                <>
                  <legend>
                    <strong>{sectionName(s)}</strong>
                  </legend>
                  {s.entries.map((e) => (
                    <Check
                      key={e.id}
                      class="child"
                      label={`${entryName(e)}${present.has(e.id) ? ' (already included)' : ''}`}
                      checked={chosen.has(e.id)}
                      onChange={(on) => toggle(e.id, on)}
                    />
                  ))}
                </>
              )}
            </fieldset>
          ))}
          {targetSection && (
            <p class="small muted">
              Selected entries are added to "{targetSection.title || sectionSpec(targetSection.type).label}".
            </p>
          )}
        </>
      )}
    </Dialog>
  );
}
