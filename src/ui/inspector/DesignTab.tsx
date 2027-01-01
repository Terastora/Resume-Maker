import { ChevronRight, RotateCcw } from 'lucide-preact';
import { useEffect, useId, useState } from 'preact/hooks';
import {
  DESIGN_KEYS,
  PROPS,
  PROP_GROUPS,
  validateProp,
  type Design,
  type DesignKey,
  type PropGroup,
} from '../../model/design';
import type { ResumeDoc } from '../../model/types';
import { edit, editor, findEntry, findSection, select } from '../../state/editor';
import { useStore } from '../../state/store';
import { resolveDesign } from '../../templates';
import { Check, IconButton } from '../common/controls';
import { confirmAction } from '../common/dialog';
import { sectionName } from '../editor/actions';
import { openPhotoDialog } from '../dialogs/PhotoDialog';

type Level = 'document' | 'header' | 'section' | 'entry';

const HEADER_GROUPS: PropGroup[] = ['Header', 'Photograph'];

function Control({
  k,
  value,
  onChange,
  labelId,
}: {
  k: DesignKey;
  value: Design[DesignKey];
  onChange: (v: Design[DesignKey], merge: boolean) => void;
  labelId: string;
}) {
  const p = PROPS[k];
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = (raw: string) => {
    const v = validateProp(k, raw);
    if (v === undefined) setText(String(value));
    else {
      setText(String(v));
      if (v !== value) onChange(v, false);
    }
  };
  switch (p.type) {
    case 'number':
      return (
        <div class="prop-row">
          <input
            type="range"
            aria-labelledby={labelId}
            min={p.min}
            max={p.max}
            step={p.step}
            value={Number(value)}
            onInput={(e) => onChange(Number(e.currentTarget.value), true)}
          />
          <div class="unit-input">
            <input
              class="input"
              inputMode="decimal"
              aria-labelledby={labelId}
              value={text}
              onInput={(e) => setText(e.currentTarget.value)}
              onBlur={() => commit(text)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commit(text);
                const dir = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : 0;
                if (!dir) return;
                e.preventDefault();
                commit(String(Math.round((Number(value) + dir * p.step) * 100) / 100));
              }}
            />
            <span>{p.unit}</span>
          </div>
        </div>
      );
    case 'color':
      return (
        <div class="prop-row">
          <input
            type="color"
            aria-labelledby={labelId}
            value={String(value)}
            onInput={(e) => onChange(e.currentTarget.value, true)}
          />
          <input
            class="input num"
            aria-labelledby={labelId}
            maxLength={7}
            value={text}
            onInput={(e) => setText(e.currentTarget.value)}
            onBlur={() => commit(text.startsWith('#') ? text : `#${text}`)}
            onKeyDown={(e) => e.key === 'Enter' && commit(text.startsWith('#') ? text : `#${text}`)}
          />
        </div>
      );
    case 'select':
      return (
        <select
          class="input"
          aria-labelledby={labelId}
          value={String(value)}
          onChange={(e) => onChange(e.currentTarget.value, false)}
        >
          {p.options.map(([v, label]) => (
            <option key={v} value={v}>
              {label}
            </option>
          ))}
        </select>
      );
    case 'text':
      return (
        <input
          class="input"
          aria-labelledby={labelId}
          maxLength={p.max}
          value={String(value)}
          onInput={(e) => onChange(e.currentTarget.value, true)}
        />
      );
    case 'toggle':
      return null;
  }
}

function Property({
  k,
  value,
  own,
  from,
  onChange,
  onReset,
}: {
  k: DesignKey;
  value: Design[DesignKey];
  own: boolean;
  from: string;
  onChange: (v: Design[DesignKey], merge: boolean) => void;
  onReset: () => void;
}) {
  const p = PROPS[k];
  const id = useId();
  const reset = own && (
    <IconButton label={`Reset to ${from}`} side="left" onClick={onReset}>
      <RotateCcw size={13} />
    </IconButton>
  );
  if (p.type === 'toggle')
    return (
      <div class="prop-row">
        <Check label={p.label} checked={Boolean(value)} onChange={(v) => onChange(v, false)} />
        {own && <span class="dot" title="Changed here" />}
        <span class="spacer" />
        {reset}
      </div>
    );
  return (
    <div>
      <div class="prop-label">
        <span id={id}>{p.label}</span>
        {own && <span class="dot" title="Changed here" />}
        {reset}
      </div>
      <Control k={k} value={value} onChange={onChange} labelId={id} />
      {p.help && <p class="small muted">{p.help}</p>}
    </div>
  );
}

const remembered = new Set<string>(['Page', 'Typography', 'Header']);

function Group({ name, changed, children }: { name: string; changed: boolean; children: preact.ComponentChildren }) {
  const [open, setOpen] = useState(remembered.has(name));
  return (
    <details
      class="group-box"
      open={open}
      onToggle={(e) => {
        const now = e.currentTarget.open;
        setOpen(now);
        if (now) remembered.add(name);
        else remembered.delete(name);
      }}
    >
      <summary>
        <ChevronRight size={15} />
        {name}
        {changed && <span class="dot" title="Contains changes" />}
      </summary>
      {open && <div>{children}</div>}
    </details>
  );
}

export function DesignTab({ doc }: { doc: ResumeDoc }) {
  const selection = useStore(editor, (s) => s.selection);
  const [documentLevel, setDocumentLevel] = useState(false);
  const [sectionLevel, setSectionLevel] = useState(false);
  const [advanced, setAdvanced] = useState(false);
  useEffect(() => {
    setDocumentLevel(false);
    setSectionLevel(false);
  }, [selection]);

  const section = findSection(doc, selection?.section);
  const entry = findEntry(doc, selection?.section, selection?.entry);
  const level: Level =
    documentLevel || !selection
      ? 'document'
      : selection.section === 'header'
        ? 'header'
        : entry && !sectionLevel
          ? 'entry'
          : section
            ? 'section'
            : 'document';

  const base = resolveDesign(doc);
  const inSection = { ...base, ...section?.style };
  const own: Partial<Design> = level === 'entry' ? entry!.style : level === 'section' ? section!.style : doc.design;
  const effective: Design = level === 'entry' ? { ...inSection, ...own } : level === 'section' ? inSection : base;
  const from = level === 'entry' ? 'section' : level === 'section' ? 'document' : 'template';

  const keys = DESIGN_KEYS.filter((k) => {
    const p = PROPS[k];
    if (level === 'header') return HEADER_GROUPS.includes(p.group);
    return level === 'document' || p.scope?.includes(level);
  }).filter((k) => PROPS[k].when?.(effective) ?? true);

  const change = (apply: (target: Partial<Design>) => void, key?: string) =>
    edit(
      (d) =>
        apply(
          level === 'entry'
            ? findEntry(d, section!.id, entry!.id)!.style
            : level === 'section'
              ? findSection(d, section!.id)!.style
              : d.design,
        ),
      key && `design:${level}:${entry?.id ?? section?.id ?? ''}:${key}`,
    );
  const reset = (list: DesignKey[]) => change((t) => list.forEach((k) => delete t[k]));
  const changedHere = keys.filter((k) => k in own);

  const property = (k: DesignKey) => (
    <Property
      key={k}
      k={k}
      value={effective[k]}
      own={k in own}
      from={from}
      onChange={(v, merge) => change((t) => void Object.assign(t, { [k]: v }), merge ? k : undefined)}
      onReset={() => reset([k])}
    />
  );

  return (
    <>
      <nav class="scope" aria-label="Where changes apply">
        <button
          type="button"
          aria-current={level === 'document'}
          onClick={() => (selection ? setDocumentLevel(true) : undefined)}
        >
          Document
        </button>
        {selection?.section === 'header' && (
          <>
            <ChevronRight size={13} />
            <button type="button" aria-current={level === 'header'} onClick={() => setDocumentLevel(false)}>
              Header
            </button>
          </>
        )}
        {section && (
          <>
            <ChevronRight size={13} />
            <button
              type="button"
              aria-current={level === 'section'}
              onClick={() => {
                setDocumentLevel(false);
                setSectionLevel(true);
              }}
            >
              {sectionName(section)}
            </button>
          </>
        )}
        {entry && (
          <>
            <ChevronRight size={13} />
            <button
              type="button"
              aria-current={level === 'entry'}
              onClick={() => {
                setDocumentLevel(false);
                setSectionLevel(false);
              }}
            >
              {entry.title || entry.subtitle || 'Entry'}
            </button>
          </>
        )}
      </nav>
      <div class="panel-scroll">
        {(level === 'section' || level === 'entry') && (
          <p class="pad small muted">
            Changes here apply to this {level} only. Everything else is inherited from the {from}.
          </p>
        )}
        {PROP_GROUPS.map((g) => {
          const inGroup = keys.filter((k) => PROPS[k].group === g && (advanced || !PROPS[k].advanced || k in own));
          if (!inGroup.length) return null;
          return (
            <Group key={g} name={g} changed={inGroup.some((k) => k in own)}>
              {inGroup.map(property)}
              {g === 'Photograph' && (
                <button type="button" class="btn" onClick={openPhotoDialog}>
                  {doc.photo ? 'Edit photograph' : 'Add photograph'}
                </button>
              )}
              {inGroup.some((k) => k in own) && (
                <button type="button" class="btn link" onClick={() => reset(inGroup)}>
                  Reset {g.toLowerCase()} to {from}
                </button>
              )}
            </Group>
          );
        })}
        <div class="pad">
          <Check label="Show advanced options" checked={advanced} onChange={setAdvanced} />
          <div class="panel-actions">
            <button type="button" class="btn" disabled={!changedHere.length} onClick={() => reset(DESIGN_KEYS)}>
              Reset this {level === 'header' ? 'document' : level}
            </button>
            {level === 'document' && (
              <button
                type="button"
                class="btn quiet"
                onClick={() =>
                  confirmAction({
                    title: 'Reset all styling',
                    message:
                      'Removes every style change from the document, its sections and entries. Your text is not affected, and this can be undone.',
                    action: 'Reset styling',
                    run: () =>
                      edit((d) => {
                        d.design = {};
                        for (const s of d.sections) {
                          s.style = {};
                          for (const e of s.entries) e.style = {};
                        }
                      }),
                  })
                }
              >
                Reset everything
              </button>
            )}
          </div>
          {section && level === 'document' && (
            <button type="button" class="btn link" onClick={() => select(null)}>
              Clear selection
            </button>
          )}
        </div>
      </div>
    </>
  );
}
