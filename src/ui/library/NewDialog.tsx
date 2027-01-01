import { useMemo, useState } from 'preact/hooks';
import { copyDoc, newDoc } from '../../model/create';
import { sampleDoc } from '../../model/sample';
import { app, errorText, notify, profileOf, saveToLibrary, setPrefs, uniqueName } from '../../state/app';
import { useStore } from '../../state/store';
import { DEFAULT_TEMPLATE, TEMPLATES, templateById } from '../../templates';
import { TextField } from '../common/controls';
import { CancelButton, Dialog, closeDialog } from '../common/dialog';
import {
  TemplateCard,
  TemplateFilterSelect,
  useFilteredTemplates,
  type TemplateFilter,
} from '../inspector/TemplatesTab';
import { openInEditor } from '../router';

type Start = 'blank' | 'example' | 'profile';

export function NewDialog() {
  const profile = useStore(app, (s) => profileOf(s.docs));
  const [start, setStart] = useState<Start>(profile ? 'profile' : 'blank');
  const [template, setTemplate] = useState(DEFAULT_TEMPLATE);
  const [name, setName] = useState('');
  const [filter, setFilter] = useState<TemplateFilter>('all');
  const shown = useFilteredTemplates(filter);
  const samples = useMemo(() => new Map(TEMPLATES.map((t) => [t.id, sampleDoc({ template: t.id })])), []);
  const fallback = uniqueName(start === 'example' ? 'Example resume' : 'Untitled resume');

  const create = async () => {
    const init = { name: name.trim() || fallback, template };
    const doc =
      start === 'example'
        ? sampleDoc(init)
        : start === 'profile' && profile
          ? copyDoc(profile, { ...init, kind: 'resume', design: {} }, true)
          : newDoc(init);
    try {
      await saveToLibrary(doc);
      const { recentTemplates } = app.get().prefs;
      setPrefs({ recentTemplates: [template, ...recentTemplates.filter((t) => t !== template)].slice(0, 4) });
      closeDialog();
      openInEditor(doc.id);
    } catch (e) {
      notify(`The resume could not be created: ${errorText(e)}`, { kind: 'error' });
    }
  };

  const options: [Start, string, string][] = [
    ...(profile
      ? [
          [
            'profile',
            'From master profile',
            'Copies everything from your profile. Hide or remove what this resume does not need.',
          ] as [Start, string, string],
        ]
      : []),
    ['blank', 'Blank', 'Common sections, ready to fill in.'],
    ['example', 'Example content', 'A fictional person, to try out the editor.'],
  ];

  return (
    <Dialog
      wide
      title="New resume"
      onSubmit={() => void create()}
      footer={
        <>
          <CancelButton />
          <button type="submit" class="btn primary">
            Create with {templateById(template).name}
          </button>
        </>
      }
    >
      <div class="new-top">
        <div class="choices" role="radiogroup" aria-label="Start with">
          {options.map(([id, title, text]) => (
            <label class="choice" key={id}>
              <input type="radio" name="start" checked={start === id} onChange={() => setStart(id)} />
              <span>
                <strong>{title}</strong>
                <span class="small muted">{text}</span>
              </span>
            </label>
          ))}
        </div>
        <div class="field" style={{ gap: '12px' }}>
          <TextField label="Name" value={name} placeholder={fallback} onInput={setName} />
          <TemplateFilterSelect value={filter} onChange={setFilter} />
        </div>
      </div>
      <ul class="template-grid wide-grid">
        {shown.map((t) => (
          <li key={t.id}>
            <TemplateCard
              name={t.name}
              note={t.description}
              simple={t.machineReadable}
              doc={samples.get(t.id)!}
              pressed={template === t.id}
              onClick={() => setTemplate(t.id)}
            />
          </li>
        ))}
      </ul>
    </Dialog>
  );
}
