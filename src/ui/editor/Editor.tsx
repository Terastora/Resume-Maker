import {
  ChevronDown,
  ChevronUp,
  CircleAlert,
  CircleCheck,
  Download,
  Eye,
  LibraryBig,
  ListTree,
  LoaderCircle,
  Menu as MenuIcon,
  Minus,
  PanelLeft,
  PanelRight,
  Plus,
  Redo2,
  ScanSearch,
  SlidersHorizontal,
  TriangleAlert,
  Undo2,
} from 'lucide-preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Design } from '../../model/design';
import type { ResumeDoc } from '../../model/types';
import { copyDoc } from '../../model/create';
import { app, duplicateDoc, errorText, notify, profileOf, saveToLibrary, setPrefs, trashDoc } from '../../state/app';
import { edit, editor, flush, redo, select, snapshot, undo } from '../../state/editor';
import { useStore } from '../../state/store';
import { printDocument } from '../../export/print';
import { resolveDesign } from '../../templates';
import { IconButton } from '../common/controls';
import { isDialogOpen, openDialog } from '../common/dialog';
import { IconMenu, MenuButton, type MenuItem } from '../common/menu';
import { AddSectionDialog } from '../dialogs/AddSectionDialog';
import { DocumentSettingsDialog, VariantDialog } from '../dialogs/DocumentDialogs';
import { ExportDialog } from '../dialogs/ExportDialog';
import { HistoryDialog } from '../dialogs/HistoryDialog';
import { InsertDialog } from '../dialogs/InsertDialog';
import { openPhotoDialog } from '../dialogs/PhotoDialog';
import { PreferencesDialog, ShortcutsDialog, StorageDialog, restoreLayout } from '../dialogs/SettingsDialogs';
import { chooseImport } from '../files';
import { DesignTab } from '../inspector/DesignTab';
import { ReviewTab, useFindings } from '../inspector/ReviewTab';
import { TemplatesTab } from '../inspector/TemplatesTab';
import { openInEditor, openLibrary } from '../router';
import { Canvas } from './Canvas';
import { ContentPanel } from './ContentPanel';
import { layoutStore } from './layoutStore';

type Tab = 'design' | 'templates' | 'review';
type View = 'content' | 'preview' | 'design' | 'review';

const ZOOM_STEP = 1.1;
const ZOOM_MIN = 0.25;
const ZOOM_MAX = 4;
const LEFT: [min: number, max: number] = [280, 560];
const RIGHT: [min: number, max: number] = [264, 460];

const zoomBy = (factor: number) =>
  setPrefs({ zoom: Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, layoutStore.get().scale * factor)) * 100) / 100 });

function goToPage(n: number): void {
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sheets = document.querySelectorAll('.sheet');
  sheets[n - 1]?.scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' });
}

const saveVersion = async () => {
  await flush();
  if (await snapshot('Saved version', false)) notify('Version saved. Changes are also saved automatically.');
};

/* ---------- menus ---------- */

function fileMenu(doc: ResumeDoc): MenuItem[] {
  const leave = (action: Promise<unknown>) =>
    void action.catch((e: unknown) => notify(errorText(e), { kind: 'error' }));
  return [
    { label: 'All resumes', run: openLibrary },
    { label: 'Import', shortcut: 'Ctrl+O', run: chooseImport },
    'separator',
    {
      label: 'Duplicate',
      run: () =>
        leave(
          flush()
            .then(() => duplicateDoc(editor.get().doc!))
            .then((d) => openInEditor(d.id)),
        ),
    },
    { label: 'Create variant', run: () => openDialog(<VariantDialog doc={doc} />) },
    {
      label: 'Create master profile from this resume',
      disabled: doc.kind === 'profile' || !!profileOf(app.get().docs),
      run: () => {
        const profile = copyDoc(doc, { kind: 'profile', name: 'Master profile', folder: '', targetRole: '' });
        leave(
          saveToLibrary(profile).then(() =>
            notify('Master profile created.', { action: { label: 'Open', run: () => openInEditor(profile.id) } }),
          ),
        );
      },
    },
    'separator',
    { label: 'Save version', shortcut: 'Ctrl+S', run: () => void saveVersion() },
    { label: 'Version history', run: () => openDialog(<HistoryDialog />) },
    'separator',
    { label: 'Export', shortcut: 'Ctrl+E', run: () => openDialog(<ExportDialog />) },
    { label: 'Print', shortcut: 'Ctrl+P', run: () => printDocument() },
    'separator',
    { label: 'Storage and backup', run: () => openDialog(<StorageDialog />) },
    {
      label: 'Move to trash',
      danger: true,
      run: () =>
        leave(
          flush()
            .then(() => trashDoc(editor.get().doc!))
            .then(openLibrary),
        ),
    },
  ];
}

const editMenu = (): MenuItem[] => {
  const { past, future, selection } = editor.get();
  return [
    { label: 'Undo', shortcut: 'Ctrl+Z', disabled: !past.length, run: undo },
    { label: 'Redo', shortcut: 'Ctrl+Y', disabled: !future.length, run: redo },
    'separator',
    { label: 'Insert existing content', run: () => openDialog(<InsertDialog />) },
    { label: 'Clear selection', shortcut: 'Esc', disabled: !selection, run: () => select(null) },
  ];
};

const viewMenu = (preview: () => void, inspector: { open: boolean; toggle: () => void }): MenuItem[] => {
  const { prefs } = app.get();
  return [
    {
      label: 'Content panel',
      shortcut: 'Alt+1',
      checked: prefs.leftOpen,
      run: () => setPrefs({ leftOpen: !prefs.leftOpen }),
    },
    {
      label: 'Inspector',
      shortcut: 'Alt+2',
      checked: inspector.open,
      run: inspector.toggle,
    },
    { label: 'Preview without panels', shortcut: 'Alt+3', run: preview },
    { label: 'Show margins', checked: prefs.guides, run: () => setPrefs({ guides: !prefs.guides }) },
    'separator',
    {
      label: 'Fit to width',
      shortcut: 'Alt+0',
      checked: prefs.zoom === 'width',
      run: () => setPrefs({ zoom: 'width' }),
    },
    { label: 'Fit whole page', checked: prefs.zoom === 'page', run: () => setPrefs({ zoom: 'page' }) },
    { label: 'Actual size', checked: prefs.zoom === 1, run: () => setPrefs({ zoom: 1 }) },
    'separator',
    { label: 'Restore default layout', run: restoreLayout },
    { label: 'Preferences', run: () => openDialog(<PreferencesDialog />) },
  ];
};

const documentMenu = (doc: ResumeDoc): MenuItem[] => [
  { label: 'Document settings', run: () => openDialog(<DocumentSettingsDialog />) },
  { label: 'Add section', run: () => openDialog(<AddSectionDialog />) },
  { label: doc.photo ? 'Edit photograph' : 'Add photograph', run: openPhotoDialog },
  'separator',
  { group: 'Length' },
  ...(
    [
      ['auto', 'As long as needed'],
      ['prefer1', 'Prefer one page'],
      ['strict1', 'One page, tighter limits'],
      ['prefer2', 'Prefer two pages'],
    ] as [Design['lengthMode'], string][]
  ).map(([mode, label]) => ({
    label,
    checked: resolveDesign(doc).lengthMode === mode,
    run: () => edit((d) => void (d.design.lengthMode = mode)),
  })),
];

const helpMenu = (): MenuItem[] => [
  { label: 'Keyboard shortcuts', shortcut: '?', run: () => openDialog(<ShortcutsDialog />) },
  { label: 'How documents are stored', run: () => openDialog(<StorageDialog />) },
];

/* ---------- parts ---------- */

function SaveStatus() {
  const save = useStore(editor, (s) => s.save);
  const error = useStore(editor, (s) => s.saveError);
  if (save === 'failed')
    return (
      <button type="button" class="btn danger" title={error} onClick={() => void flush()}>
        <CircleAlert size={15} />
        Not saved. Retry
      </button>
    );
  return (
    <span class="save-state" role="status" title="Saved in this browser">
      {save === 'saved' ? <CircleCheck size={14} /> : <LoaderCircle size={14} />}
      <span>{save === 'saved' ? 'Saved' : 'Saving'}</span>
    </span>
  );
}

function Resizer({
  side,
  width,
  limits,
  onChange,
}: {
  side: 'left' | 'right';
  width: number;
  limits: [number, number];
  onChange: (w: number) => void;
}) {
  const set = (w: number) => onChange(Math.round(Math.min(limits[1], Math.max(limits[0], w))));
  const sign = side === 'left' ? 1 : -1;
  return (
    <div
      class="resizer"
      role="separator"
      tabIndex={0}
      aria-orientation="vertical"
      aria-label={side === 'left' ? 'Resize content panel' : 'Resize inspector'}
      aria-valuenow={width}
      aria-valuemin={limits[0]}
      aria-valuemax={limits[1]}
      onPointerDown={(e) => {
        const el = e.currentTarget;
        const start = e.clientX;
        el.setPointerCapture(e.pointerId);
        el.classList.add('active');
        const moved = (m: PointerEvent) => set(width + sign * (m.clientX - start));
        el.addEventListener('pointermove', moved);
        el.addEventListener(
          'lostpointercapture',
          () => {
            el.removeEventListener('pointermove', moved);
            el.classList.remove('active');
          },
          { once: true },
        );
      }}
      onKeyDown={(e) => {
        const d = e.key === 'ArrowLeft' ? -16 : e.key === 'ArrowRight' ? 16 : 0;
        if (!d) return;
        e.preventDefault();
        set(width + sign * d);
      }}
    />
  );
}

function StatusBar({ doc }: { doc: ResumeDoc }) {
  const l = useStore(layoutStore, (s) => s);
  const zoom = useStore(app, (s) => s.prefs.zoom);
  const d = resolveDesign(doc);
  const paper = { a4: 'A4', letter: 'US Letter', legal: 'US Legal', custom: `${d.paperWidth} × ${d.paperHeight} mm` }[
    d.paper
  ];
  const percent = `${Math.round(l.scale * 100)}%`;
  const fixed = [0.5, 0.75, 1, 1.25, 1.5, 2];
  return (
    <footer class="statusbar">
      <span class="group num">
        {l.pages > 1 && (
          <IconButton label="Previous page" side="right" disabled={l.page <= 1} onClick={() => goToPage(l.page - 1)}>
            <ChevronUp size={14} />
          </IconButton>
        )}
        Page {l.page} of {l.pages || 1}
        {l.pages > 1 && (
          <IconButton label="Next page" side="up" disabled={l.page >= l.pages} onClick={() => goToPage(l.page + 1)}>
            <ChevronDown size={14} />
          </IconButton>
        )}
      </span>
      <span class="optional">{paper}</span>
      {l.fit?.failed && (
        <span class="status-warn" title="The content does not fit at a readable size, so your own settings are shown.">
          <TriangleAlert size={13} />
          Does not fit {l.fit.target} {l.fit.target === 1 ? 'page' : 'pages'}
        </span>
      )}
      {!!l.fit?.changes.length && (
        <span class="optional" title={l.fit.changes.join('\n')}>
          Fitted: {l.fit.changes.length} {l.fit.changes.length === 1 ? 'setting' : 'settings'} tightened
        </span>
      )}
      {l.clipped > 0 && (
        <span class="status-warn">
          <TriangleAlert size={13} />
          Content is cut off
        </span>
      )}
      {!l.fontsReady && (
        <span class="status-warn">
          <TriangleAlert size={13} />A font could not be loaded
        </span>
      )}
      <span class="spacer" />
      <span class="group">
        <IconButton label="Zoom out" side="up" onClick={() => zoomBy(1 / ZOOM_STEP)}>
          <Minus size={14} />
        </IconButton>
        <select
          aria-label="Zoom"
          class="num"
          value={String(zoom)}
          onChange={(e) => {
            const v = e.currentTarget.value;
            setPrefs({ zoom: v === 'width' || v === 'page' ? v : Number(v) });
          }}
        >
          <option value="width">{zoom === 'width' ? `Width ${percent}` : 'Fit width'}</option>
          <option value="page">{zoom === 'page' ? `Page ${percent}` : 'Fit page'}</option>
          {typeof zoom === 'number' && !fixed.includes(zoom) && <option value={String(zoom)}>{percent}</option>}
          {fixed.map((z) => (
            <option key={z} value={String(z)}>
              {z * 100}%
            </option>
          ))}
        </select>
        <IconButton label="Zoom in" side="left" onClick={() => zoomBy(ZOOM_STEP)}>
          <Plus size={14} />
        </IconButton>
      </span>
    </footer>
  );
}

/** Limits reached and adjustments made by page fitting, shown above the design controls. */
function FitNotice() {
  const fit = useStore(layoutStore, (s) => s.fit);
  if (!fit?.target) return null;
  if (fit.failed)
    return (
      <div class="pad">
        <div class="banner">
          <TriangleAlert size={15} />
          <span>
            The content does not fit {fit.target} {fit.target === 1 ? 'page' : 'pages'} without becoming hard to read.
            Shorten or hide some entries. Your own settings are shown until it fits.
          </span>
        </div>
      </div>
    );
  if (!fit.changes.length) return null;
  return (
    <details class="group-box">
      <summary>Fitted to {fit.target === 1 ? 'one page' : `${fit.target} pages`}</summary>
      <div class="small">
        <ul style={{ margin: 0, paddingInlineStart: '18px' }}>
          {fit.changes.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
        <span class="muted">Your own settings are kept and return when there is room.</span>
      </div>
    </details>
  );
}

const inField = (t: EventTarget | null) =>
  t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));

function useMedia(query: string): boolean {
  const [matches, setMatches] = useState(() => matchMedia(query).matches);
  useEffect(() => {
    const media = matchMedia(query);
    const update = () => setMatches(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);
  return matches;
}

/* ---------- editor ---------- */

export function Editor({ doc }: { doc: ResumeDoc }) {
  const prefs = useStore(app, (s) => s.prefs);
  const canUndo = useStore(editor, (s) => s.past.length > 0);
  const canRedo = useStore(editor, (s) => s.future.length > 0);
  const [tab, setTab] = useState<Tab>('design');
  const [view, setView] = useState<View>('content');
  const [preview, setPreview] = useState(false);
  const small = useMedia('(max-width: 760px)');
  // On medium screens the inspector covers part of the page, so it starts closed and is not remembered.
  const narrow = useMedia('(max-width: 1180px)');
  const [drawer, setDrawer] = useState(false);
  const inspectorOpen = narrow ? drawer : prefs.rightOpen;
  const toggleInspector = useRef(() => {});
  toggleInspector.current = () => (narrow ? setDrawer(!drawer) : setPrefs({ rightOpen: !prefs.rightOpen }));
  const exitRef = useRef<HTMLButtonElement>(null);
  const findings = useFindings(doc);
  const attention = findings.filter((f) => f.severity !== 'suggestion').length;

  useEffect(() => {
    document.title = `${doc.name || 'Untitled'} - Resume Studio`;
    return () => void (document.title = 'Resume Studio');
  }, [doc.name]);

  useEffect(() => {
    if (preview) exitRef.current?.focus();
  }, [preview]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isDialogOpen()) return;
      const ctrl = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      const now = app.get().prefs;
      const run = (action: () => void) => {
        e.preventDefault();
        action();
      };
      if (ctrl && !e.altKey) {
        if (key === 'z') run(e.shiftKey ? redo : undo);
        else if (key === 'y') run(redo);
        else if (key === 's') run(() => void saveVersion());
        else if (key === 'e') run(() => openDialog(<ExportDialog />));
        else if (key === 'o') run(chooseImport);
      } else if (e.altKey && !ctrl) {
        // `code` is used because Alt changes the character on some keyboards.
        if (e.code === 'Digit1') run(() => setPrefs({ leftOpen: !now.leftOpen }));
        else if (e.code === 'Digit2') run(() => toggleInspector.current());
        else if (e.code === 'Digit3') run(() => setPreview((p) => !p));
        else if (e.code === 'Equal') run(() => zoomBy(ZOOM_STEP));
        else if (e.code === 'Minus') run(() => zoomBy(1 / ZOOM_STEP));
        else if (e.code === 'Digit0') run(() => setPrefs({ zoom: 'width' }));
      } else if (key === 'escape') {
        if (inField(e.target)) (e.target as HTMLElement).blur();
        else {
          setPreview(false);
          select(null);
        }
      } else if (e.key === '?' && !inField(e.target)) run(() => openDialog(<ShortcutsDialog />));
    };
    addEventListener('keydown', onKeyDown);
    return () => removeEventListener('keydown', onKeyDown);
  }, []);

  const show = (v: View) => {
    setView(v);
    if (v === 'design' && tab === 'review') setTab('design');
    if (v === 'review') setTab('review');
  };
  const menus: [string, () => MenuItem[]][] = [
    ['File', () => fileMenu(doc)],
    ['Edit', editMenu],
    ['View', () => viewMenu(() => setPreview(true), { open: inspectorOpen, toggle: toggleInspector.current })],
    ['Document', () => documentMenu(doc)],
    ['Help', helpMenu],
  ];
  const tabs: [Tab, string][] = [
    ['design', 'Design'],
    ['templates', 'Templates'],
    ['review', 'Review'],
  ];
  const tabButton = ([id, label]: [Tab, string]) => (
    <button
      key={id}
      type="button"
      role="tab"
      id={`tab-${id}`}
      aria-controls="inspector"
      aria-selected={tab === id}
      tabIndex={tab === id ? 0 : -1}
      onClick={() => setTab(id)}
    >
      {label}
      {id === 'review' && attention > 0 && <span class="count">{attention}</span>}
    </button>
  );
  const onTabKey = (e: KeyboardEvent) => {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    const at = tabs.findIndex(([t]) => t === tab);
    const next = tabs[(at + step + tabs.length) % tabs.length]![0];
    setTab(next);
    document.getElementById(`tab-${next}`)?.focus();
  };
  // Small screens show every panel through the tabs at the bottom, whatever the desktop layout is.
  const left = prefs.leftOpen || small;
  const right = inspectorOpen || small;

  return (
    <div class={`editor ${preview ? 'previewing' : ''}`}>
      <header class="topbar">
        <a class="brand icon-btn" href="#/" aria-label="All resumes" data-tip="All resumes" data-side="right">
          <LibraryBig size={18} />
        </a>
        <nav class="menubar" aria-label="Menus">
          {menus.map(([label, items]) => (
            <MenuButton key={label} label={label} items={items} />
          ))}
        </nav>
        <div class="compact-menu">
          <IconMenu
            label="Menu"
            side="right"
            items={() =>
              menus.flatMap(([label, items]): MenuItem[] => [
                { group: label },
                ...items().filter((i) => i !== 'separator' && !('group' in i)),
              ])
            }
          >
            <MenuIcon size={18} />
          </IconMenu>
        </div>
        <div class="divider-v hide-small" />
        <input
          class="input docname"
          aria-label="Document name"
          value={doc.name}
          maxLength={200}
          onInput={(e) => edit((d) => void (d.name = e.currentTarget.value), 'name')}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
        <SaveStatus />
        <span class="spacer" />
        <IconButton label="Undo" disabled={!canUndo} onClick={undo}>
          <Undo2 size={17} />
        </IconButton>
        <IconButton label="Redo" disabled={!canRedo} onClick={redo}>
          <Redo2 size={17} />
        </IconButton>
        <span class="hide-small" style={{ display: 'contents' }}>
          <IconButton
            class="hide-small"
            label="Content panel"
            aria-pressed={prefs.leftOpen}
            onClick={() => setPrefs({ leftOpen: !prefs.leftOpen })}
          >
            <PanelLeft size={17} />
          </IconButton>
          <IconButton
            class="hide-small"
            label="Inspector"
            aria-pressed={inspectorOpen}
            onClick={() => toggleInspector.current()}
          >
            <PanelRight size={17} />
          </IconButton>
          <button type="button" class="btn quiet hide-small" onClick={() => setPreview(true)}>
            <Eye size={15} />
            Preview
          </button>
        </span>
        <button type="button" class="btn primary" onClick={() => openDialog(<ExportDialog />)}>
          <Download size={15} />
          Export
        </button>
      </header>
      <main
        class="workspace"
        data-view={view}
        style={{ '--left': left ? `${prefs.leftWidth}px` : '0px', '--right': right ? `${prefs.rightWidth}px` : '0px' }}
      >
        {left ? (
          <section class="panel left" aria-label="Content">
            <ContentPanel doc={doc} />
            <Resizer
              side="left"
              width={prefs.leftWidth}
              limits={LEFT}
              onChange={(leftWidth) => setPrefs({ leftWidth })}
            />
          </section>
        ) : (
          <div />
        )}
        <section class="canvas-wrap" aria-label="Pages">
          {preview && (
            <button ref={exitRef} type="button" class="btn exit-preview" onClick={() => setPreview(false)}>
              Back to editing
            </button>
          )}
          <Canvas
            doc={doc}
            onPick={() => {
              if (small) setView('content');
            }}
          />
        </section>
        {right && (
          <section class="panel right" aria-label="Inspector">
            <Resizer
              side="right"
              width={prefs.rightWidth}
              limits={RIGHT}
              onChange={(rightWidth) => setPrefs({ rightWidth })}
            />
            <div class="tabs" role="tablist" aria-label="Inspector" onKeyDown={onTabKey}>
              {tabs.map(tabButton)}
            </div>
            <div
              id="inspector"
              role="tabpanel"
              aria-labelledby={`tab-${tab}`}
              style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column' }}
            >
              {tab === 'design' && <FitNotice />}
              {view === 'design' && (
                <div class="only-small pad">
                  <button type="button" class="btn" onClick={() => setTab(tab === 'design' ? 'templates' : 'design')}>
                    {tab === 'design' ? 'Choose a template' : 'Adjust details'}
                  </button>
                </div>
              )}
              {tab === 'design' && <DesignTab doc={doc} />}
              {tab === 'templates' && <TemplatesTab doc={doc} />}
              {tab === 'review' && (
                <ReviewTab doc={doc} findings={findings} onPick={() => small && setView('content')} />
              )}
            </div>
          </section>
        )}
      </main>
      <StatusBar doc={doc} />
      <nav class="mobile-tabs" role="tablist" aria-label="Views">
        {(
          [
            ['content', 'Content', <ListTree key="i" size={19} />],
            ['preview', 'Preview', <Eye key="i" size={19} />],
            ['design', 'Design', <SlidersHorizontal key="i" size={19} />],
            ['review', 'Review', <ScanSearch key="i" size={19} />],
          ] as [View, string, preact.VNode][]
        ).map(([id, label, icon]) => (
          <button key={id} type="button" role="tab" aria-selected={view === id} onClick={() => show(id)}>
            {icon}
            {label}
          </button>
        ))}
      </nav>
    </div>
  );
}
