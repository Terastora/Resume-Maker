import {
  ChevronRight,
  ClipboardPaste,
  Copy,
  CopyPlus,
  Eye,
  EyeOff,
  MoreHorizontal,
  Trash2,
  UserRound,
  X,
} from 'lucide-preact';
import { useEffect, useRef } from 'preact/hooks';
import { uid } from '../../model/create';
import { formatRange } from '../../model/dates';
import { richText, safeUrl } from '../../model/rich';
import { sectionSpec } from '../../model/sections';
import type { Entry, EntryField, Personal, ResumeDoc, Section } from '../../model/types';
import { profileOf } from '../../state/app';
import { app } from '../../state/app';
import { edit, editEntry, editSection, editor, select } from '../../state/editor';
import { useStore } from '../../state/store';
import { resolveDesign } from '../../templates';
import { IconButton, Segmented, TextField } from '../common/controls';
import { openDialog } from '../common/dialog';
import { IconMenu, openContextMenu, type MenuItem } from '../common/menu';
import { RichField } from '../common/RichField';
import { Grip } from '../common/sortable';
import { AddSectionDialog } from '../dialogs/AddSectionDialog';
import { InsertDialog } from '../dialogs/InsertDialog';
import { openPhotoDialog } from '../dialogs/PhotoDialog';
import {
  addEntry,
  clipboard,
  copyStyle,
  pasteStyle,
  copyToClipboard,
  deleteEntry,
  deleteSection,
  duplicateEntry,
  duplicateSection,
  moveEntry,
  moveEntryTo,
  moveSection,
  pasteEntry,
  sectionName,
  toggleEntry,
  toggleSection,
} from './actions';
import { AddButton, EntryForm, SkillLevels } from './EntryForm';

const ICON = 15;

/* ---------- personal details ---------- */

const PERSONAL: [key: Exclude<keyof Personal, 'extra'>, label: string, type: 'text' | 'email' | 'tel' | 'url'][] = [
  ['name', 'Full name', 'text'],
  ['headline', 'Headline', 'text'],
  ['email', 'Email', 'email'],
  ['phone', 'Telephone', 'tel'],
  ['location', 'Location', 'text'],
  ['website', 'Website', 'url'],
  ['linkedin', 'LinkedIn', 'url'],
  ['github', 'GitHub', 'url'],
];

function PersonalForm({ doc }: { doc: ResumeDoc }) {
  const p = doc.personal;
  const error = (key: string, value: string): string | undefined => {
    if (!value.trim()) return undefined;
    if (key === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) return 'This address looks incomplete.';
    if (['website', 'linkedin', 'github'].includes(key) && !safeUrl(value))
      return 'Not a valid address, so it will be plain text.';
    return undefined;
  };
  return (
    <div class="section-body">
      {PERSONAL.map(([key, label, type]) => {
        const message = error(key, p[key]);
        return (
          <TextField
            key={key}
            label={label}
            type={type}
            value={p[key]}
            {...(message && { error: message })}
            onInput={(v) => edit((d) => void (d.personal[key] = v), `personal:${key}`)}
          />
        );
      })}
      {p.extra.map((f, i) => (
        <div class="inline-fields" key={f.id}>
          <TextField
            label="Detail"
            value={f.label}
            onInput={(v) => edit((d) => void (d.personal.extra[i]!.label = v), `${f.id}:label`)}
          />
          <TextField
            label="Value"
            value={f.value}
            onInput={(v) => edit((d) => void (d.personal.extra[i]!.value = v), `${f.id}:value`)}
          />
          <IconButton label="Remove detail" side="left" onClick={() => edit((d) => void d.personal.extra.splice(i, 1))}>
            <X size={16} />
          </IconButton>
        </div>
      ))}
      <div class="panel-actions">
        <button
          type="button"
          class="btn link"
          onClick={() => edit((d) => void d.personal.extra.push({ id: uid(), label: '', value: '' }))}
        >
          Add another detail
        </button>
        <span class="spacer" />
        <button type="button" class="btn" onClick={openPhotoDialog}>
          {doc.photo ? 'Edit photograph' : 'Add photograph'}
        </button>
      </div>
    </div>
  );
}

/* ---------- entries ---------- */

function entryMenu(doc: ResumeDoc, s: Section, e: Entry, index: number): MenuItem[] {
  const spec = sectionSpec(s.type);
  const others = doc.sections.filter((x) => x.id !== s.id && x.mode === 'entries');
  return [
    { label: 'Duplicate', icon: <CopyPlus size={ICON} />, shortcut: 'Ctrl+D', run: () => duplicateEntry(s.id, e.id) },
    { label: 'Copy', icon: <Copy size={ICON} />, shortcut: 'Ctrl+C', run: () => copyToClipboard(s.id, e.id) },
    {
      label: 'Paste below',
      icon: <ClipboardPaste size={ICON} />,
      shortcut: 'Ctrl+V',
      disabled: !clipboard.get().entry,
      run: () => pasteEntry(s.id, e.id),
    },
    'separator',
    { label: 'Move up', shortcut: 'Alt+↑', disabled: index === 0, run: () => moveEntry(s.id, index, index - 1) },
    {
      label: 'Move down',
      shortcut: 'Alt+↓',
      disabled: index === s.entries.length - 1,
      run: () => moveEntry(s.id, index, index + 1),
    },
    ...(others.length
      ? [
          { group: 'Move to' },
          ...others.map((o) => ({ label: sectionName(o), run: () => moveEntryTo(s.id, e.id, o.id) })),
        ]
      : []),
    { label: 'Copy formatting', disabled: !Object.keys(e.style).length, run: () => copyStyle(e.style) },
    { label: 'Paste formatting', disabled: !clipboard.get().style, run: () => pasteStyle(s.id, e.id) },
    { group: 'Show in document' },
    ...(Object.entries(spec.fields) as [EntryField, string][]).map(([field, label]) => ({
      label,
      checked: !e.hidden.includes(field),
      run: () =>
        editEntry(s.id, e.id, (x) => {
          x.hidden = x.hidden.includes(field) ? x.hidden.filter((f) => f !== field) : [...x.hidden, field];
        }),
    })),
    'separator',
    {
      label: 'Start on a new page',
      checked: e.breakBefore,
      run: () => editEntry(s.id, e.id, (x) => void (x.breakBefore = !x.breakBefore)),
    },
    {
      label: 'Delete',
      icon: <Trash2 size={ICON} />,
      shortcut: 'Del',
      danger: true,
      run: () => deleteEntry(s.id, e.id),
    },
  ];
}

function EntryRow({
  doc,
  section: s,
  entry: e,
  index,
  open,
}: {
  doc: ResumeDoc;
  section: Section;
  entry: Entry;
  index: number;
  open: boolean;
}) {
  const name = e.title || e.subtitle || richText(e.body).split('\n')[0] || `New ${sectionSpec(s.type).item}`;
  const d = resolveDesign(doc);
  const dates = formatRange(e, {
    format: d.dateFormat,
    present: d.presentLabel,
    expected: d.expectedLabel,
    lang: doc.lang,
  });
  const onKeyDown = (k: KeyboardEvent) => {
    const ctrl = k.ctrlKey || k.metaKey;
    const key = k.key.toLowerCase();
    if (ctrl && key === 'd') duplicateEntry(s.id, e.id);
    else if (ctrl && key === 'c') copyToClipboard(s.id, e.id);
    else if (ctrl && key === 'v') pasteEntry(s.id, e.id);
    else if (k.altKey && key === 'arrowup') moveEntry(s.id, index, index - 1);
    else if (k.altKey && key === 'arrowdown') moveEntry(s.id, index, index + 1);
    else if (key === 'delete') deleteEntry(s.id, e.id);
    else return;
    k.preventDefault();
    k.stopPropagation();
  };
  return (
    <li data-sort data-entry-row={e.id}>
      <div
        class={`row ${open ? 'selected' : ''} ${e.visible ? '' : 'is-hidden'}`}
        onContextMenu={(m) => openContextMenu(m, entryMenu(doc, s, e, index), `Actions for ${name}`)}
      >
        <Grip label={name} index={index} count={s.entries.length} onMove={(from, to) => moveEntry(s.id, from, to)} />
        <button
          type="button"
          class="row-main"
          aria-expanded={open}
          onClick={() => select(open ? { section: s.id } : { section: s.id, entry: e.id })}
          onKeyDown={onKeyDown}
        >
          <ChevronRight size={ICON} />
          <span class="text">{name}</span>
          {dates && <span class="secondary text">{dates}</span>}
        </button>
        <IconButton
          label={e.visible ? 'Hide entry' : 'Show entry'}
          small
          side="left"
          onClick={() => toggleEntry(s.id, e.id)}
        >
          {e.visible ? <Eye size={ICON} /> : <EyeOff size={ICON} />}
        </IconButton>
        <IconMenu label="Entry actions" small side="left" items={() => entryMenu(doc, s, e, index)}>
          <MoreHorizontal size={16} />
        </IconMenu>
      </div>
      {open && <EntryForm section={s} entry={e} />}
    </li>
  );
}

/* ---------- sections ---------- */

function sectionMenu(doc: ResumeDoc, s: Section, index: number): MenuItem[] {
  const { layout } = resolveDesign(doc);
  const side = layout === 'side-left' || layout === 'side-right';
  const column = (label: string, value: Section['column']): MenuItem => ({
    label,
    checked: s.column === value,
    run: () => editSection(s.id, (x) => void (x.column = value)),
  });
  return [
    { label: 'Duplicate section', icon: <CopyPlus size={ICON} />, run: () => duplicateSection(s.id) },
    {
      label: 'Paste entry',
      icon: <ClipboardPaste size={ICON} />,
      disabled: !clipboard.get().entry,
      run: () => pasteEntry(s.id),
    },
    'separator',
    { label: 'Move up', shortcut: 'Alt+↑', disabled: index === 0, run: () => moveSection(index, index - 1) },
    {
      label: 'Move down',
      shortcut: 'Alt+↓',
      disabled: index === doc.sections.length - 1,
      run: () => moveSection(index, index + 1),
    },
    { label: 'Copy formatting', disabled: !Object.keys(s.style).length, run: () => copyStyle(s.style) },
    { label: 'Paste formatting', disabled: !clipboard.get().style, run: () => pasteStyle(s.id) },
    ...(side
      ? [
          { group: 'Column' },
          column('Chosen by template', 'auto'),
          column('Main column', 'main'),
          column('Side column', 'side'),
        ]
      : []),
    'separator',
    {
      label: 'Start on a new page',
      checked: s.breakBefore,
      run: () => editSection(s.id, (x) => void (x.breakBefore = !x.breakBefore)),
    },
    { label: 'Delete section', icon: <Trash2 size={ICON} />, danger: true, run: () => deleteSection(s.id) },
  ];
}

function SectionRow({
  doc,
  section: s,
  index,
  open,
  entry,
}: {
  doc: ResumeDoc;
  section: Section;
  index: number;
  open: boolean;
  entry: string | undefined;
}) {
  const spec = sectionSpec(s.type);
  const name = sectionName(s);
  const profile = useStore(app, (x) => profileOf(x.docs));
  const onKeyDown = (k: KeyboardEvent) => {
    if (!k.altKey || (k.key !== 'ArrowUp' && k.key !== 'ArrowDown')) return;
    k.preventDefault();
    moveSection(index, index + (k.key === 'ArrowUp' ? -1 : 1));
  };
  return (
    <li class="section" data-sort data-section={s.id}>
      <div
        class={`row ${open && !entry ? 'selected' : ''} ${s.visible ? '' : 'is-hidden'}`}
        onContextMenu={(m) => openContextMenu(m, sectionMenu(doc, s, index), `Actions for ${name}`)}
      >
        <Grip label={name} index={index} count={doc.sections.length} onMove={moveSection} />
        <button
          type="button"
          class="row-main"
          aria-expanded={open}
          onClick={() => select(open && !entry ? null : { section: s.id })}
          onKeyDown={onKeyDown}
        >
          <ChevronRight size={ICON} />
          <span class="text">{name}</span>
          {s.mode === 'entries' && s.entries.length > 0 && <span class="secondary num">{s.entries.length}</span>}
        </button>
        <IconButton
          label={s.visible ? 'Hide section' : 'Show section'}
          small
          side="left"
          onClick={() => toggleSection(s.id)}
        >
          {s.visible ? <Eye size={ICON} /> : <EyeOff size={ICON} />}
        </IconButton>
        <IconMenu label="Section actions" small side="left" items={() => sectionMenu(doc, s, index)}>
          <MoreHorizontal size={16} />
        </IconMenu>
      </div>
      {open && (
        <div class="section-body">
          <TextField
            label="Heading"
            value={s.title}
            placeholder={spec.label}
            onInput={(v) => editSection(s.id, (x) => void (x.title = v), 'title')}
          />
          <div>
            <Segmented
              label="Content type"
              value={s.mode}
              options={[
                ['entries', 'Entries'],
                ['text', 'Free text'],
              ]}
              onChange={(mode) => editSection(s.id, (x) => void (x.mode = mode))}
            />
          </div>
          {s.mode === 'text' ? (
            <RichField
              label="Text"
              value={s.text}
              onChange={(v) => editSection(s.id, (x) => void (x.text = v), 'text')}
              {...(spec.group === 'Skills' && { placeholder: 'One per line, or separated by commas' })}
            />
          ) : (
            <>
              {s.entries.length > 0 && (
                <ul class="entries">
                  {s.entries.map((e, i) => (
                    <EntryRow key={e.id} doc={doc} section={s} entry={e} index={i} open={entry === e.id} />
                  ))}
                </ul>
              )}
              <div class="panel-actions">
                <AddButton label={`Add ${spec.item}`} onClick={() => addEntry(s.id)} />
                {profile && doc.kind === 'resume' && (
                  <button type="button" class="btn quiet" onClick={() => openDialog(<InsertDialog target={s.id} />)}>
                    Insert from profile
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </li>
  );
}

export function ContentPanel({ doc }: { doc: ResumeDoc }) {
  const selection = useStore(editor, (s) => s.selection);
  const ref = useRef<HTMLDivElement>(null);
  // Selecting on the page brings the matching row into view here.
  useEffect(() => {
    if (!selection) return;
    const row = ref.current!.querySelector(
      selection.entry ? `[data-entry-row="${selection.entry}"]` : `[data-section="${selection.section}"]`,
    );
    row?.scrollIntoView({ block: 'nearest' });
  }, [selection]);
  const header = selection?.section === 'header';
  return (
    <>
      <div class="content-head">
        <h2>Content</h2>
        <button type="button" class="btn quiet" onClick={() => openDialog(<AddSectionDialog />)}>
          Add section
        </button>
      </div>
      <div class="panel-scroll" ref={ref}>
        <div class="section" data-section="header">
          <div class={`row ${header ? 'selected' : ''}`}>
            <span class="grip" style={{ cursor: 'default' }}>
              <UserRound size={ICON} />
            </span>
            <button
              type="button"
              class="row-main"
              aria-expanded={header}
              onClick={() => select(header ? null : { section: 'header' })}
            >
              <ChevronRight size={ICON} />
              <span class="text">Personal details</span>
            </button>
          </div>
          {header && <PersonalForm doc={doc} />}
        </div>
        <ul class="sections" aria-label="Sections">
          {doc.sections.map((s, i) => (
            <SectionRow
              key={s.id}
              doc={doc}
              section={s}
              index={i}
              open={selection?.section === s.id}
              entry={selection?.section === s.id ? selection.entry : undefined}
            />
          ))}
        </ul>
        <div class="add-section">
          <AddButton label="Add section" onClick={() => openDialog(<AddSectionDialog />)} />
        </div>
        <SkillLevels />
      </div>
    </>
  );
}
