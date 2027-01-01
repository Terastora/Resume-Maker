import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import type { ResumeDoc } from '../../model/types';
import { geometry } from '../../render/blocks';
import { ensureFonts } from '../../render/fonts';
import { layoutDocument, type Layout } from '../../render/layout';
import { app } from '../../state/app';
import { editor, select, type Selection } from '../../state/editor';
import { useStore } from '../../state/store';
import { resolveDesign } from '../../templates';
import { layoutStore } from './layoutStore';

const matches = (el: HTMLElement, s: Selection) =>
  el.dataset.sec === s.section && (!s.entry || el.dataset.entry === s.entry);

/** Outlines selected content: one box per column and page. */
function drawSelection(root: HTMLElement, selection: Selection | null): void {
  root.querySelectorAll('.sel-box').forEach((b) => b.remove());
  if (!selection) return;
  for (const sheet of root.querySelectorAll<HTMLElement>('.sheet')) {
    const columns = new Map<Element | null, HTMLElement[]>();
    for (const el of sheet.querySelectorAll<HTMLElement>('[data-sec]')) {
      if (matches(el, selection)) columns.set(el.parentElement, [...(columns.get(el.parentElement) ?? []), el]);
    }
    const origin = sheet.getBoundingClientRect();
    for (const els of columns.values()) {
      const boxes = els.map((e) => e.getBoundingClientRect());
      const left = Math.min(...boxes.map((b) => b.left)) - origin.left;
      const top = Math.min(...boxes.map((b) => b.top)) - origin.top;
      const right = Math.max(...boxes.map((b) => b.right)) - origin.left;
      const bottom = Math.max(...boxes.map((b) => b.bottom)) - origin.top;
      const box = document.createElement('div');
      box.className = 'sel-box';
      box.style.cssText = `left:${left - 5}px;top:${top - 4}px;width:${right - left + 10}px;height:${bottom - top + 8}px`;
      sheet.append(box);
    }
  }
}

export function Canvas({ doc, onPick }: { doc: ResumeDoc; onPick: () => void }) {
  const scroller = useRef<HTMLDivElement>(null);
  const holder = useRef<HTMLDivElement>(null);
  const step = useRef(0);
  const picked = useRef(false);
  const [layout, setLayout] = useState<Layout | null>(null);
  const [error, setError] = useState('');
  const [box, setBox] = useState({ width: 0, height: 0, padX: 0, padY: 0 });
  const zoom = useStore(app, (s) => s.prefs.zoom);
  const guides = useStore(app, (s) => s.prefs.guides);
  const selection = useStore(editor, (s) => s.selection);

  useLayoutEffect(() => {
    const el = scroller.current!;
    const measure = () => {
      const style = getComputedStyle(el);
      setBox({
        width: el.offsetWidth,
        height: el.offsetHeight,
        padX: parseFloat(style.paddingLeft),
        padY: parseFloat(style.paddingTop),
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // At most one layout per frame, and only for the latest document.
  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      const ready = await ensureFonts(doc, resolveDesign(doc));
      if (cancelled) return;
      requestAnimationFrame(() => {
        if (cancelled) return;
        try {
          const next = layoutDocument(doc, step.current);
          step.current = next.fit.step;
          layoutStore.set({
            pages: next.pages.length,
            design: next.design,
            fit: next.fit,
            clipped: next.clipped,
            fontsReady: ready,
            page: Math.min(layoutStore.get().page, next.pages.length),
          });
          setLayout(next);
          setError('');
        } catch (e) {
          console.error(e);
          setError('This document could not be laid out. Undo the last change to continue.');
        }
      });
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [doc]);

  const geo = layout && geometry(layout.design);
  const scrollbar = 14;
  const fitWidth = geo ? (box.width - 2 * box.padX - scrollbar) / geo.width : 1;
  const scale =
    zoom === 'width'
      ? Math.min(fitWidth, 1.6)
      : zoom === 'page' && geo
        ? Math.min(fitWidth, (box.height - 2 * box.padY) / geo.height)
        : Number(zoom) || 1;

  // Pages are plain DOM produced by the layout engine, so they are placed by hand.
  useLayoutEffect(() => {
    if (!layout || !geo) return;
    holder.current!.replaceChildren(
      ...layout.pages.map((page) => {
        const sheet = document.createElement('div');
        sheet.className = 'sheet';
        sheet.append(page);
        return sheet;
      }),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- geo is derived from layout
  }, [layout]);

  useLayoutEffect(() => {
    if (!layout || !geo) return;
    const root = holder.current!;
    layoutStore.set({ scale });
    for (const sheet of root.children as HTMLCollectionOf<HTMLElement>) {
      sheet.style.width = `${geo.width * scale}px`;
      sheet.style.height = `${geo.height * scale}px`;
      (sheet.firstElementChild as HTMLElement).style.transform = `scale(${scale})`;
      sheet.querySelector('.guide')?.remove();
      if (!guides) continue;
      const g = document.createElement('div');
      g.className = 'guide';
      g.style.cssText = `left:${geo.left * scale}px;top:${geo.top * scale}px;width:${geo.contentWidth * scale}px;height:${(geo.height - geo.top - geo.bottom) * scale}px`;
      sheet.append(g);
    }
    drawSelection(root, editor.get().selection);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- geo is derived from layout
  }, [layout, scale, guides]);

  useEffect(() => {
    const root = holder.current!;
    drawSelection(root, selection);
    // A selection made on the page is already in view.
    if (!picked.current) root.querySelector('.sel-box')?.scrollIntoView({ block: 'nearest' });
    picked.current = false;
  }, [selection]);

  const onScroll = () => {
    const middle = scroller.current!.getBoundingClientRect().top + box.height / 2;
    const sheets = [...holder.current!.children];
    const at = sheets.findIndex((s) => s.getBoundingClientRect().bottom >= middle);
    const page = at < 0 ? sheets.length : at + 1;
    if (page !== layoutStore.get().page) layoutStore.set({ page });
  };

  const onClick = (e: MouseEvent) => {
    // Links in the preview select their entry instead of leaving the editor.
    e.preventDefault();
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-sec]');
    picked.current = true;
    if (!el) {
      if ((e.target as HTMLElement).closest('.sheet')) select(null);
      return;
    }
    select({ section: el.dataset.sec!, ...(el.dataset.entry && { entry: el.dataset.entry }) });
    onPick();
  };

  return (
    // Arrow keys scroll the preview once it has focus; clicking is a shortcut for the content list.
    <div
      class="canvas"
      ref={scroller}
      tabIndex={0}
      role="region"
      aria-label="Document preview"
      onScroll={onScroll}
      onClick={onClick}
    >
      <div class="canvas-pages" ref={holder} />
      {!layout && !error && <p class="canvas-message">Preparing pages</p>}
      {error && (
        <p class="canvas-message" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
