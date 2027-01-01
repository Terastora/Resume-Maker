import {
  FileText,
  Folder,
  HardDrive,
  LayoutGrid,
  List,
  MoreHorizontal,
  Plus,
  Search,
  Settings,
  TriangleAlert,
  Trash2,
  Upload,
  UserRound,
} from 'lucide-preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { newDoc } from '../../model/create';
import type { ResumeDoc } from '../../model/types';
import { entryText } from '../../model/view';
import {
  app,
  duplicateDoc,
  errorText,
  notify,
  profileOf,
  refreshLibrary,
  restoreDoc,
  resumes,
  saveToLibrary,
  setPrefs,
  trashDoc,
} from '../../state/app';
import { useStore } from '../../state/store';
import { removeDoc } from '../../storage/documents';
import type { Prefs } from '../../storage/prefs';
import { templateById } from '../../templates';
import { IconButton, Segmented } from '../common/controls';
import { confirmAction, isDialogOpen, openDialog, promptText } from '../common/dialog';
import { IconMenu, openContextMenu, type MenuItem } from '../common/menu';
import { Thumbnail } from '../common/Thumbnail';
import { VariantDialog } from '../dialogs/DocumentDialogs';
import { PreferencesDialog, ShortcutsDialog, StorageDialog } from '../dialogs/SettingsDialogs';
import { chooseImport } from '../files';
import { openInEditor } from '../router';
import { formatMoment } from '../time';
import { NewDialog } from './NewDialog';

type Place = { kind: 'all' } | { kind: 'folder'; name: string } | { kind: 'trash' };

const attempt = (action: Promise<unknown>) =>
  void action.catch((e: unknown) => notify(errorText(e), { kind: 'error' }));

const SORTS: Record<Prefs['sort'], [label: string, compare: (a: ResumeDoc, b: ResumeDoc) => number]> = {
  updated: ['Last edited', (a, b) => b.updated - a.updated],
  created: ['Date created', (a, b) => b.created - a.created],
  name: ['Name', (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })],
};

const searchText = (d: ResumeDoc): string =>
  [
    d.name,
    d.targetRole,
    d.folder,
    d.personal.name,
    d.personal.headline,
    ...d.sections.flatMap((s) => [s.title, s.text, ...s.entries.map(entryText)]),
  ]
    .join('\n')
    .toLocaleLowerCase();

const deleteForever = (docs: ResumeDoc[]) =>
  confirmAction({
    title: docs.length === 1 ? 'Delete permanently' : 'Empty trash',
    message: `${docs.length === 1 ? `"${docs[0]!.name}" and its version history` : `${docs.length} resumes and their version history`} will be removed from this browser. This cannot be undone.`,
    action: 'Delete permanently',
    run: () => attempt(Promise.all(docs.map((d) => removeDoc(d.id))).then(refreshLibrary)),
  });

function docMenu(doc: ResumeDoc, folders: string[]): MenuItem[] {
  const moveTo = (folder: string) => attempt(saveToLibrary({ ...doc, folder }));
  return [
    { label: 'Open', run: () => openInEditor(doc.id) },
    {
      label: 'Rename',
      run: () =>
        promptText({
          title: 'Rename resume',
          label: 'Name',
          value: doc.name,
          action: 'Rename',
          run: (name) => attempt(saveToLibrary({ ...doc, name, updated: Date.now() })),
        }),
    },
    { label: 'Duplicate', run: () => attempt(duplicateDoc(doc)) },
    { label: 'Create variant', run: () => openDialog(<VariantDialog doc={doc} />) },
    { group: 'Move to folder' },
    ...folders.map((f) => ({ label: f, checked: doc.folder === f, run: () => moveTo(doc.folder === f ? '' : f) })),
    {
      label: 'New folder',
      run: () =>
        promptText({ title: 'New folder', label: 'Folder name', value: '', action: 'Create and move', run: moveTo }),
    },
    'separator',
    { label: 'Move to trash', danger: true, icon: <Trash2 size={15} />, run: () => attempt(trashDoc(doc)) },
  ];
}

const trashMenu = (doc: ResumeDoc): MenuItem[] => [
  { label: 'Restore', run: () => attempt(restoreDoc(doc)) },
  { label: 'Delete permanently', danger: true, run: () => deleteForever([doc]) },
];

function Details({ doc, trashed }: { doc: ResumeDoc; trashed: boolean }) {
  return trashed ? (
    <span class="doc-title">{doc.name}</span>
  ) : (
    <a class="doc-title" href={`#/edit/${doc.id}`}>
      {doc.name}
    </a>
  );
}

export function Library() {
  const docs = useStore(app, (s) => s.docs);
  const prefs = useStore(app, (s) => s.prefs);
  const storageError = useStore(app, (s) => s.storageError);
  const [place, setPlace] = useState<Place>({ kind: 'all' });
  const [query, setQuery] = useState('');
  const search = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isDialogOpen()) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        chooseImport();
      }
      if (e.altKey && e.code === 'KeyN') {
        e.preventDefault();
        openDialog(<NewDialog />);
      }
      if ((e.target as HTMLElement).matches('input, select, textarea')) return;
      if (e.key === '/') {
        e.preventDefault();
        search.current?.focus();
      } else if (e.key === '?') openDialog(<ShortcutsDialog />);
    };
    addEventListener('keydown', onKeyDown);
    return () => removeEventListener('keydown', onKeyDown);
  }, []);

  const all = resumes(docs);
  const trash = docs.filter((d) => d.deleted);
  const profile = profileOf(docs);
  const folders = [...new Set(all.map((d) => d.folder))].filter(Boolean).sort((a, b) => a.localeCompare(b));
  // A folder disappears with its last document.
  const here: Place = place.kind === 'folder' && !folders.includes(place.name) ? { kind: 'all' } : place;
  const trashed = here.kind === 'trash';
  const inPlace = trashed ? trash : here.kind === 'folder' ? all.filter((d) => d.folder === here.name) : all;
  const words = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  const shown = inPlace
    .filter((d) => !words.length || words.every((w) => searchText(d).includes(w)))
    .sort(SORTS[prefs.sort][1]);
  const title = here.kind === 'folder' ? here.name : trashed ? 'Trash' : 'Resumes';

  const openProfile = () => {
    if (profile) return openInEditor(profile.id);
    const created = newDoc({ kind: 'profile', name: 'Master profile' });
    attempt(saveToLibrary(created).then(() => openInEditor(created.id)));
  };
  const menu = (d: ResumeDoc) => () => (trashed ? trashMenu(d) : docMenu(d, folders));
  const open = () => openDialog(<NewDialog />);
  const navItem = (label: string, icon: preact.VNode, count: number, to: Place, current: boolean) => (
    <button key={label} type="button" class="nav-item" aria-current={current} onClick={() => setPlace(to)}>
      {icon}
      {label}
      <span class="num">{count}</span>
    </button>
  );
  const facts = (d: ResumeDoc) =>
    d.targetRole ? `${templateById(d.template).name}, ${d.targetRole}` : templateById(d.template).name;

  return (
    <div class="library">
      <header class="topbar">
        <a class="brand" href="#/">
          <FileText size={19} />
          <span>Resume Studio</span>
        </a>
        <span class="spacer" />
        <button type="button" class="btn quiet" onClick={() => openDialog(<StorageDialog />)}>
          <HardDrive size={15} />
          <span>
            Storage<span class="hide-small"> and backup</span>
          </span>
        </button>
        <IconButton label="Preferences" side="left" onClick={() => openDialog(<PreferencesDialog />)}>
          <Settings size={17} />
        </IconButton>
      </header>
      <div class="library-body">
        <nav class="library-nav" aria-label="Library">
          {navItem('All resumes', <FileText size={16} />, all.length, { kind: 'all' }, here.kind === 'all')}
          <button
            type="button"
            class="nav-item"
            onClick={openProfile}
            title="One place for everything you may want to reuse"
          >
            <UserRound size={16} />
            {profile ? 'Master profile' : 'Create master profile'}
          </button>
          {folders.length > 0 && <h2>Folders</h2>}
          {folders.map((f) =>
            navItem(
              f,
              <Folder size={16} />,
              all.filter((d) => d.folder === f).length,
              { kind: 'folder', name: f },
              here.kind === 'folder' && here.name === f,
            ),
          )}
          <span class="spacer" />
          {navItem('Trash', <Trash2 size={16} />, trash.length, { kind: 'trash' }, trashed)}
        </nav>
        <main class="library-main">
          {storageError && (
            <div class="banner error" role="alert" style={{ marginBottom: '16px' }}>
              <TriangleAlert size={15} />
              <span>
                This browser does not allow the page to store data ({storageError}). You can still work, but export your
                resume before closing the page or it will be lost.
              </span>
            </div>
          )}
          <div class="library-tools">
            <h1>{title}</h1>
            <div class="search">
              <Search size={15} />
              <input
                ref={search}
                class="input"
                type="search"
                aria-label="Search resumes"
                placeholder="Search"
                value={query}
                onInput={(e) => setQuery(e.currentTarget.value)}
              />
            </div>
            <select
              class="input"
              style={{ width: 'auto' }}
              aria-label="Sort by"
              value={prefs.sort}
              onChange={(e) => setPrefs({ sort: e.currentTarget.value as Prefs['sort'] })}
            >
              {Object.entries(SORTS).map(([k, [label]]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
            <Segmented
              label="Layout"
              value={prefs.library}
              options={[
                ['grid', <LayoutGrid key="g" size={15} />, 'Grid'],
                ['list', <List key="l" size={15} />, 'List'],
              ]}
              onChange={(library) => setPrefs({ library })}
            />
            {trashed ? (
              <button type="button" class="btn danger" disabled={!trash.length} onClick={() => deleteForever(trash)}>
                Empty trash
              </button>
            ) : (
              <>
                <button type="button" class="btn" onClick={chooseImport}>
                  <Upload size={15} />
                  Import
                </button>
                <button type="button" class="btn primary" onClick={open}>
                  <Plus size={16} />
                  New resume
                </button>
              </>
            )}
          </div>
          {shown.length === 0 ? (
            <div class="empty">
              {words.length ? (
                <>
                  <h2>No matches for "{query}"</h2>
                  <p class="muted">The search covers names, target roles, folders and the text of each resume.</p>
                </>
              ) : trashed ? (
                <>
                  <h2>Trash is empty</h2>
                  <p class="muted">Deleted resumes stay here until you remove them permanently.</p>
                </>
              ) : (
                <>
                  <h2>No resumes yet</h2>
                  <p class="muted">
                    Start from a template, or import a resume you already have as JSON, Word, PDF, Markdown or text.
                    Files are read on this device.
                  </p>
                  <div class="panel-actions">
                    <button type="button" class="btn primary" onClick={open}>
                      New resume
                    </button>
                    <button type="button" class="btn" onClick={chooseImport}>
                      Import
                    </button>
                  </div>
                </>
              )}
            </div>
          ) : prefs.library === 'grid' ? (
            <ul class="doc-grid" aria-label={title}>
              {shown.map((d) => (
                <li
                  class="doc-card"
                  key={d.id}
                  onContextMenu={(e) => openContextMenu(e, menu(d)(), `Actions for ${d.name}`)}
                >
                  {trashed ? (
                    <div class="doc-open">
                      <Thumbnail doc={d} />
                    </div>
                  ) : (
                    <a class="doc-open" href={`#/edit/${d.id}`} tabIndex={-1} aria-hidden="true">
                      <Thumbnail doc={d} />
                    </a>
                  )}
                  <div class="doc-meta">
                    <div>
                      <Details doc={d} trashed={trashed} />
                      <div class="small muted">{facts(d)}</div>
                      <div class="small muted">{formatMoment(d.updated)}</div>
                    </div>
                    <IconMenu label={`Actions for ${d.name}`} small side="left" items={menu(d)}>
                      <MoreHorizontal size={16} />
                    </IconMenu>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <ul class="doc-list" aria-label={title}>
              {shown.map((d) => (
                <li key={d.id} onContextMenu={(e) => openContextMenu(e, menu(d)(), `Actions for ${d.name}`)}>
                  <div class="list-thumb">
                    <Thumbnail doc={d} />
                  </div>
                  <Details doc={d} trashed={trashed} />
                  <span class="muted small optional">{facts(d)}</span>
                  <span class="muted small optional">{formatMoment(d.updated)}</span>
                  <IconMenu label={`Actions for ${d.name}`} small side="left" items={menu(d)}>
                    <MoreHorizontal size={16} />
                  </IconMenu>
                </li>
              ))}
            </ul>
          )}
        </main>
      </div>
    </div>
  );
}
