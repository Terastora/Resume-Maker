/**
 * Browser printing.
 *
 * `beforeprint` also fires for the browser's own print command, so Ctrl+P prints the resume rather
 * than the editor.
 */
import { paperSize } from '../model/design';
import type { ResumeDoc } from '../model/types';
import { layoutDocument } from '../render/layout';

/** Slightly shorter than the paper, otherwise rounding can push an empty page after each one. */
const SAFETY_MM = 0.2;

export interface PrintOptions {
  grayscale?: boolean;
  photo?: boolean;
}

let options: PrintOptions = {};

export function installPrinting(current: () => ResumeDoc | null): void {
  let root: HTMLElement | undefined;
  let style: HTMLStyleElement | undefined;
  window.addEventListener('beforeprint', () => {
    const source = current();
    if (!source) return;
    const layout = layoutDocument(options.photo === false ? { ...source, photo: null } : source);
    const { width, height } = paperSize(layout.design);
    style = document.createElement('style');
    style.textContent = `@page { size: ${width}mm ${height}mm; margin: 0 }`;
    root = document.createElement('div');
    root.id = 'print-root';
    if (options.grayscale) root.style.filter = 'grayscale(1)';
    for (const page of layout.pages) page.style.height = `${height - SAFETY_MM}mm`;
    root.append(...layout.pages);
    document.head.append(style);
    document.body.append(root);
    document.body.classList.add('printing');
  });
  window.addEventListener('afterprint', () => {
    root?.remove();
    style?.remove();
    document.body.classList.remove('printing');
    options = {};
  });
}

export function printDocument(next: PrintOptions = {}): void {
  options = next;
  window.print();
}
