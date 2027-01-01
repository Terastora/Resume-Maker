import { Plus, RefreshCw, X } from 'lucide-preact';
import { uid } from '../../model/create';
import { isReversed } from '../../model/dates';
import { safeUrl } from '../../model/rich';
import { SKILL_LEVELS, sectionSpec } from '../../model/sections';
import type { Entry, Section } from '../../model/types';
import { app } from '../../state/app';
import { editEntry } from '../../state/editor';
import { useStore } from '../../state/store';
import { Check, IconButton, TextField } from '../common/controls';
import { DateField } from '../common/DateField';
import { RichField } from '../common/RichField';
import { sourceOf, updateFromSource } from './actions';

export function EntryForm({ section, entry: e }: { section: Section; entry: Entry }) {
  const spec = sectionSpec(section.type);
  const docs = useStore(app, (s) => s.docs);
  const source = sourceOf(e, docs);
  const set = <K extends keyof Entry>(key: K, value: Entry[K], merge = true) =>
    editEntry(section.id, e.id, (x) => void (x[key] = value), merge ? key : undefined);
  const text = (
    key: 'title' | 'subtitle' | 'location' | 'url' | 'level',
    extra: { list?: string; placeholder?: string; error?: string } = {},
  ) =>
    spec.fields[key] && <TextField label={spec.fields[key]} value={e[key]} onInput={(v) => set(key, v)} {...extra} />;

  return (
    <div class="entry-body">
      {source && (
        <div class="banner plain">
          <RefreshCw size={15} />
          <div>
            Copied from "{source.doc.name}". Changes there do not affect this resume.{' '}
            {source.changed && (
              <button type="button" class="btn link" onClick={() => updateFromSource(section.id, e.id, source.entry)}>
                Replace with the source version
              </button>
            )}
          </div>
        </div>
      )}
      {text('title')}
      {text('subtitle')}
      {text('location')}
      {spec.dates === 'range' && (
        <>
          <div class="date-row">
            <DateField label="Start" value={e.start} onChange={(v) => set('start', v)} />
            {!e.current && (
              <DateField
                label={e.expected ? 'Expected end' : 'End'}
                value={e.end}
                onChange={(v) => set('end', v)}
                {...(isReversed(e.start, e.end) && { error: 'Earlier than the start date.' })}
              />
            )}
          </div>
          <div class="panel-actions">
            <Check label="Ongoing" checked={e.current} onChange={(v) => set('current', v, false)} />
            {!e.current && (
              <Check label="Expected date" checked={e.expected} onChange={(v) => set('expected', v, false)} />
            )}
          </div>
        </>
      )}
      {spec.dates === 'single' && (
        <DateField label={spec.fields.dates!} value={e.end} onChange={(v) => set('end', v)} />
      )}
      {text('level', { list: 'skill-levels', placeholder: 'Optional' })}
      {text('url', {
        placeholder: 'example.com',
        ...(e.url.trim() && !safeUrl(e.url) && { error: 'Not a valid address, so it will be plain text.' }),
      })}
      {spec.fields.body && <RichField label={spec.fields.body} value={e.body} onChange={(v) => set('body', v)} />}
      {e.fields.map((f, i) => (
        <div class="inline-fields" key={f.id}>
          <TextField
            label="Field name"
            value={f.label}
            onInput={(v) => editEntry(section.id, e.id, (x) => void (x.fields[i]!.label = v), `${f.id}:label`)}
          />
          <TextField
            label="Value"
            value={f.value}
            onInput={(v) => editEntry(section.id, e.id, (x) => void (x.fields[i]!.value = v), `${f.id}:value`)}
          />
          <IconButton
            label="Remove field"
            side="left"
            onClick={() => editEntry(section.id, e.id, (x) => void x.fields.splice(i, 1))}
          >
            <X size={16} />
          </IconButton>
        </div>
      ))}
      <button
        type="button"
        class="btn link"
        onClick={() => editEntry(section.id, e.id, (x) => void x.fields.push({ id: uid(), label: '', value: '' }))}
      >
        Add custom field
      </button>
    </div>
  );
}

export const SkillLevels = () => (
  <datalist id="skill-levels">
    {SKILL_LEVELS.map((l) => (
      <option key={l} value={l} />
    ))}
  </datalist>
);

export const AddButton = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button type="button" class="btn" onClick={onClick}>
    <Plus size={15} />
    {label}
  </button>
);
