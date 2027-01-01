import { useEffect, useState } from 'preact/hooks';
import { app } from '../state/app';
import { closeDocument, editor, openDocument } from '../state/editor';
import { useStore } from '../state/store';
import { DialogHost } from './common/dialog';
import { MenuHost } from './common/menu';
import { Notices } from './common/notices';
import { Editor } from './editor/Editor';
import { importAndStore } from './files';
import { Library } from './library/Library';
import { router } from './router';

function useAppearance(): void {
  const theme = useStore(app, (s) => s.prefs.theme);
  const density = useStore(app, (s) => s.prefs.density);
  useEffect(() => {
    const dark = matchMedia('(prefers-color-scheme: dark)');
    const apply = () =>
      (document.documentElement.dataset.theme = theme === 'system' ? (dark.matches ? 'dark' : 'light') : theme);
    apply();
    dark.addEventListener('change', apply);
    return () => dark.removeEventListener('change', apply);
  }, [theme]);
  useEffect(() => void (document.documentElement.dataset.density = density), [density]);
}

export function App() {
  useAppearance();
  const ready = useStore(app, (s) => s.ready);
  const route = useStore(router, (s) => s.route);
  const doc = useStore(editor, (s) => s.doc);
  const id = route.page === 'edit' ? route.id : null;
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    if (!ready) return;
    let cancelled = false;
    setMissing(false);
    if (id) void openDocument(id).then((found) => !cancelled && setMissing(!found));
    else void closeDocument();
    return () => {
      cancelled = true;
    };
  }, [ready, id]);

  // Files can be dropped anywhere; without this the browser would open them and leave the page.
  useEffect(() => {
    const over = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
    };
    const drop = (e: DragEvent) => {
      const file = e.dataTransfer?.files[0];
      if (!file) return;
      e.preventDefault();
      void importAndStore(file);
    };
    addEventListener('dragover', over);
    addEventListener('drop', drop);
    return () => {
      removeEventListener('dragover', over);
      removeEventListener('drop', drop);
    };
  }, []);

  return (
    <>
      {ready && !id && <Library />}
      {id && doc?.id === id && <Editor key={id} doc={doc} />}
      {id && missing && (
        <main class="empty" style={{ margin: '0 auto' }}>
          <h1 style={{ fontSize: '18px' }}>This resume is not in this browser</h1>
          <p class="muted">It may have been deleted, or the link was made on another device.</p>
          <a class="btn primary" href="#/">
            All resumes
          </a>
        </main>
      )}
      <MenuHost />
      <DialogHost />
      <Notices />
    </>
  );
}
