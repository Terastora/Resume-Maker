import { useEffect, useRef, useState } from 'preact/hooks';
import { geometry } from '../../render/blocks';
import { ensureFonts } from '../../render/fonts';
import { layoutDocument } from '../../render/layout';
import { resolveDesign } from '../../templates';
import type { ResumeDoc } from '../../model/types';

/** One layout at a time, between frames, so opening a gallery does not block typing or scrolling. */
let queue: Promise<void> = Promise.resolve();
const idle = () =>
  new Promise<void>((resolve) =>
    'requestIdleCallback' in window ? requestIdleCallback(() => resolve(), { timeout: 400 }) : setTimeout(resolve, 16),
  );

/** First page of a document, drawn by the same layout engine as the editor. */
export function Thumbnail({ doc }: { doc: ResumeDoc }) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const { width, height } = geometry(resolveDesign(doc));

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => entry?.isIntersecting && setVisible(true), {
      rootMargin: '200px',
    });
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return;
    let cancelled = false;
    const box = ref.current!;
    const scale = () => {
      const page = box.firstElementChild as HTMLElement | null;
      if (page) page.style.transform = `scale(${box.clientWidth / width})`;
    };
    queue = queue.then(async () => {
      await idle();
      if (cancelled) return;
      await ensureFonts(doc, resolveDesign(doc));
      if (cancelled) return;
      box.replaceChildren(layoutDocument(doc).pages[0]!);
      scale();
    });
    const resize = new ResizeObserver(scale);
    resize.observe(box);
    return () => {
      cancelled = true;
      resize.disconnect();
    };
  }, [doc, visible, width]);

  return <div ref={ref} class="thumb" aria-hidden="true" inert style={{ aspectRatio: `${width} / ${height}` }} />;
}
