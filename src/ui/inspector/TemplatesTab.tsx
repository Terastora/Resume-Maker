import { MoreHorizontal, ScanText } from 'lucide-preact';
import { useMemo, useState } from 'preact/hooks';
import { download, safeFilename } from '../../export/files';
import { uid } from '../../model/create';
import type { Design, DesignKey } from '../../model/design';
import { sampleDoc } from '../../model/sample';
import type { ResumeDoc, TemplatePreset } from '../../model/types';
import { app, errorText, notify, refreshLibrary, setPrefs } from '../../state/app';
import { edit, editor, undo } from '../../state/editor';
import { useStore } from '../../state/store';
import { putPreset, removePreset } from '../../storage/documents';
import { TEMPLATES, templateById, type Template } from '../../templates';
import { Check } from '../common/controls';
import { confirmAction, promptText } from '../common/dialog';
import { IconMenu } from '../common/menu';
import { Thumbnail } from '../common/Thumbnail';
import { chooseFile, importAndStore } from '../files';

/** Choices about paper and wording rather than appearance; they survive a change of template. */
const KEEP: DesignKey[] = [
  'paper',
  'orientation',
  'paperWidth',
  'paperHeight',
  'lengthMode',
  'direction',
  'dateFormat',
  'presentLabel',
  'expectedLabel',
  'photoShow',
  'footerText',
  'pageNumbers',
  'runningHeader',
];

const keep = (d: Partial<Design>): Partial<Design> =>
  Object.fromEntries(Object.entries(d).filter(([k]) => KEEP.includes(k as DesignKey)));

const MAX_RECENT = 4;

const remember = (id: string) => {
  const { recentTemplates } = app.get().prefs;
  setPrefs({ recentTemplates: [id, ...recentTemplates.filter((t) => t !== id)].slice(0, MAX_RECENT) });
};

export type TemplateFilter = 'all' | 'machine' | 'recent' | Template['category'];

export function TemplateFilterSelect({
  value,
  onChange,
}: {
  value: TemplateFilter;
  onChange: (f: TemplateFilter) => void;
}) {
  const recent = useStore(app, (s) => s.prefs.recentTemplates.length > 0);
  return (
    <select
      class="input"
      aria-label="Filter templates"
      value={value}
      onChange={(e) => onChange(e.currentTarget.value as TemplateFilter)}
    >
      <option value="all">All templates</option>
      <option value="machine">Machine-readable layouts</option>
      {recent && <option value="recent">Recently used</option>}
      {[...new Set(TEMPLATES.map((t) => t.category))].map((c) => (
        <option key={c} value={c}>
          {c}
        </option>
      ))}
    </select>
  );
}

export function useFilteredTemplates(filter: TemplateFilter): Template[] {
  const recent = useStore(app, (s) => s.prefs.recentTemplates);
  if (filter === 'recent') return recent.map(templateById);
  return TEMPLATES.filter(
    (t) => filter === 'all' || (filter === 'machine' ? t.machineReadable : t.category === filter),
  );
}

export function TemplateCard({
  name,
  note,
  simple,
  doc,
  pressed,
  onClick,
}: {
  name: string;
  note: string;
  simple?: boolean;
  doc: ResumeDoc;
  pressed: boolean;
  onClick: () => void;
}) {
  return (
    <button type="button" class="template-card" aria-pressed={pressed} onClick={onClick}>
      <Thumbnail doc={doc} />
      <strong>{name}</strong>
      <span class="small muted">{note}</span>
      {simple && (
        <span class="small simple">
          <ScanText size={13} />
          Machine-readable layout
        </span>
      )}
    </button>
  );
}

export function TemplatesTab({ doc }: { doc: ResumeDoc }) {
  const presets = useStore(app, (s) => s.presets);
  const [filter, setFilter] = useState<TemplateFilter>('all');
  const [keepStyle, setKeepStyle] = useState(false);
  // Thumbnails show the user's own content as it was when the tab opened, so typing is not slowed.
  const sample = useMemo(() => {
    const open = editor.get().doc!;
    const hasContent = open.sections.some((s) => s.text || s.entries.length);
    return hasContent ? open : { ...sampleDoc(), id: open.id };
  }, []);
  const thumb = (template: string, design: Partial<Design>) => ({
    ...sample,
    template,
    design: { ...keep(sample.design), lengthMode: 'auto' as const, ...design },
  });
  const thumbs = useMemo(() => new Map(TEMPLATES.map((t) => [t.id, thumb(t.id, {})])), [sample]); // eslint-disable-line react-hooks/exhaustive-deps -- depends on sample only
  const presetThumbs = useMemo(() => new Map(presets.map((p) => [p.id, thumb(p.base, p.design)])), [sample, presets]); // eslint-disable-line react-hooks/exhaustive-deps -- depends on sample only
  const shown = useFilteredTemplates(filter);

  const apply = (template: string, design: Partial<Design>, name: string) => {
    const lost = Object.keys(doc.design).filter((k) => !KEEP.includes(k as DesignKey)).length;
    edit((d) => {
      d.template = template;
      d.design = keepStyle ? { ...design, ...d.design } : { ...keep(d.design), ...design };
    });
    remember(template);
    if (!keepStyle && lost)
      notify(`${name} applied. ${lost} style ${lost === 1 ? 'change was' : 'changes were'} replaced.`, {
        action: { label: 'Undo', run: undo },
      });
  };

  const store = async (preset: TemplatePreset, message: string) => {
    try {
      await putPreset(preset);
      await refreshLibrary();
      notify(message);
    } catch (e) {
      notify(errorText(e), { kind: 'error' });
    }
  };

  const save = () =>
    promptText({
      title: 'Save as template',
      label: 'Template name',
      value: `${templateById(doc.template).name} custom`,
      action: 'Save template',
      run: (name) =>
        void store(
          { id: uid(), name, base: doc.template, design: doc.design, updated: Date.now() },
          `Template "${name}" saved.`,
        ),
    });

  const presetMenu = (p: TemplatePreset) => [
    {
      label: 'Update with current design',
      run: () =>
        void store(
          { ...p, base: doc.template, design: doc.design, updated: Date.now() },
          `Template "${p.name}" updated.`,
        ),
    },
    {
      label: 'Rename',
      run: () =>
        promptText({
          title: 'Rename template',
          label: 'Template name',
          value: p.name,
          action: 'Rename',
          run: (name) => void store({ ...p, name }, 'Template renamed.'),
        }),
    },
    { label: 'Duplicate', run: () => void store({ ...p, id: uid(), name: `${p.name} copy` }, 'Template duplicated.') },
    {
      label: 'Export',
      run: () =>
        download(
          JSON.stringify({ app: 'resume-studio-template', name: p.name, base: p.base, design: p.design }, null, 2),
          `${safeFilename(p.name)}.template.json`,
          'application/json',
        ),
    },
    'separator' as const,
    {
      label: 'Delete',
      danger: true,
      run: () =>
        confirmAction({
          title: 'Delete template',
          message: `"${p.name}" will be removed. Resumes that used it keep their appearance. This cannot be undone.`,
          action: 'Delete template',
          run: () => void removePreset(p.id).then(refreshLibrary),
        }),
    },
  ];

  return (
    <div class="panel-scroll">
      <div class="pad">
        <TemplateFilterSelect value={filter} onChange={setFilter} />
        <Check label="Keep my style changes when switching" checked={keepStyle} onChange={setKeepStyle} />
        <ul class="template-grid">
          {shown.map((t) => (
            <li key={t.id}>
              <TemplateCard
                name={t.name}
                note={t.description}
                simple={t.machineReadable}
                doc={thumbs.get(t.id)!}
                pressed={doc.template === t.id}
                onClick={() => apply(t.id, {}, t.name)}
              />
            </li>
          ))}
        </ul>
        <h3 class="small muted">My templates</h3>
        {presets.length === 0 && <p class="small muted">Save the current design to use it again in other resumes.</p>}
        <ul class="template-grid">
          {presets.map((p) => (
            <li key={p.id}>
              <TemplateCard
                name={p.name}
                note={`Based on ${templateById(p.base).name}`}
                doc={presetThumbs.get(p.id)!}
                pressed={false}
                onClick={() => apply(p.base, p.design, p.name)}
              />
              <IconMenu label={`Actions for ${p.name}`} small side="left" items={() => presetMenu(p)}>
                <MoreHorizontal size={16} />
              </IconMenu>
            </li>
          ))}
        </ul>
        <div class="panel-actions">
          <button type="button" class="btn" onClick={save}>
            Save current design
          </button>
          <button type="button" class="btn quiet" onClick={() => chooseFile('.json', (f) => void importAndStore(f))}>
            Import template
          </button>
        </div>
      </div>
    </div>
  );
}
