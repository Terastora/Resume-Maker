/**
 * Lays a document out into pages.
 *
 * The browser measures every block once at its real width; paginate.ts decides where pages break;
 * the same elements are then moved into fixed-size pages. Preview, print and PDF all use the result.
 */
import type { Design } from '../model/design';
import type { ResumeDoc } from '../model/types';
import { buildView, onSide, type DocView } from '../model/view';
import { resolveDesign } from '../templates';
import {
  PX_PER_PT,
  designVars,
  geometry,
  h,
  headerStyle,
  renderView,
  trimSeparators,
  type Block,
  type Geometry,
} from './blocks';
import { FIT_STEPS, compress, describeFit, fitLimits } from './fit';
import { docText, eastAsianFont } from './fonts';
import { paginate, paginateBalanced, type Item, type Pagination, type Piece } from './paginate';

export interface Layout {
  pages: HTMLElement[];
  /** The design actually used, after any fitting. */
  design: Design;
  fit: {
    /** Page limit requested by the document, or null. */
    target: number | null;
    /** True when the limit could not be met within readable sizes; the original settings are shown. */
    failed: boolean;
    step: number;
    changes: string[];
  };
  /** Content taller than a page that could not be divided. */
  clipped: number;
}

interface Measured {
  view: DocView;
  geo: Geometry;
  header: HTMLElement | null;
  /** Top of the first page's columns. */
  firstTop: number;
  main: Block[];
  side: Block[];
  mainPages: Pagination;
  sidePages: Pagination;
  pages: number;
}

let host: HTMLElement | undefined;

function measureHost(): HTMLElement {
  if (!host?.isConnected) {
    host = h('div', 'rs-measure');
    host.setAttribute('aria-hidden', 'true');
    document.body.append(host);
  }
  return host;
}

function pageElement(view: DocView, geo: Geometry, cjk: string | null): HTMLElement {
  const page = h('div', 'rs-page');
  for (const [k, v] of Object.entries(designVars(view.design, cjk))) page.style.setProperty(k, v);
  page.style.width = `${geo.width}px`;
  page.style.height = `${geo.height}px`;
  page.lang = view.lang;
  page.dir = view.design.direction;
  return page;
}

function sideColors(el: HTMLElement, view: DocView, cjk: string | null): void {
  for (const [k, v] of Object.entries(designVars(onSide(view.design), cjk))) el.style.setProperty(k, v);
}

function measure(view: DocView, cjk: string | null): Measured {
  const geo = geometry(view.design);
  const { header, main, side } = renderView(view, cjk);
  const page = pageElement(view, geo, cjk);
  const box = measureHost();
  const flow = (blocks: Block[], width: number, cls: string) => {
    const el = h('div', `rs-flow ${cls}`, ...blocks.map((b) => b.el));
    el.style.width = `${width}px`;
    if (cls) sideColors(el, view, cjk);
    page.append(el);
  };
  if (header) {
    const band = headerStyle(view.design) === 'band';
    header.style.left = band ? '0' : `${geo.left}px`;
    header.style.top = band ? '0' : `${geo.top}px`;
    header.style.width = `${band ? geo.width : geo.contentWidth}px`;
    if (band)
      header.style.padding = `${geo.top * 0.9}px ${geo.width - geo.left - geo.contentWidth}px ${geo.top * 0.8}px ${geo.left}px`;
    page.append(header);
  }
  flow(main, geo.main[0]!.width, '');
  if (geo.side) flow(side, geo.side.width, 'rs-side');
  box.replaceChildren(page);

  trimSeparators(page);
  reserveAsideHeadings(main);
  const headerTop = headerStyle(view.design) === 'band' ? 0 : geo.top;
  const headerBox = header && headerTop + header.getBoundingClientRect().height;
  const headGap = view.design.headerGap * PX_PER_PT;
  if (!header)
    for (const flowBlocks of [main, side])
      if (flowBlocks[0]?.el.querySelector('.rs-headbox') && flowBlocks[1]) flowBlocks[1].gap = headGap;
  const firstTop = headerBox ? headerBox + headGap : geo.top;

  const items = (blocks: Block[]) => blocks.map(toItem);
  const bottom = geo.height - geo.bottom;
  const perPage = geo.main.length;
  const height = (per: number) => (frame: number) => Math.max(40, bottom - (frame < per ? firstTop : geo.top));
  const flowMain = perPage > 1 ? paginateBalanced : paginate;
  const mainPages = flowMain(items(main), height(perPage), perPage);
  const sidePages = paginate(items(side), height(1));
  return {
    view,
    geo,
    header,
    firstTop,
    main,
    side,
    mainPages,
    sidePages,
    pages: Math.max(Math.ceil(mainPages.frames.length / perPage), geo.side ? sidePages.frames.length : 1),
  };
}

/** A margin heading may be taller than a very short section; extend the section so headings cannot collide. */
function reserveAsideHeadings(blocks: Block[]): void {
  const extend: [HTMLElement, number][] = [];
  blocks.forEach((b, i) => {
    const label = b.el.querySelector<HTMLElement>('.rs-heading.aside > span');
    if (!label) return;
    const body = [];
    for (let j = i + 1; blocks[j]?.el.dataset.sec === b.el.dataset.sec; j++) body.push(blocks[j]!);
    const used = body.reduce((sum, x, n) => sum + x.el.offsetHeight + (n ? x.gap : 0), 0);
    const last = body.at(-1);
    const missing = label.offsetHeight - used;
    if (last && missing > 0) extend.push([last.el, last.el.offsetHeight + missing]);
  });
  for (const [el, height] of extend) el.style.minHeight = `${height}px`;
}

function toItem(b: Block): Item {
  const height = b.el.getBoundingClientRect().height;
  let lines = 1;
  if (b.text) {
    const lineHeight = parseFloat(getComputedStyle(b.text).lineHeight);
    lines = Math.max(1, Math.round(height / lineHeight));
  }
  return { height, gap: b.gap, keepNext: b.keepNext, breakBefore: b.breakBefore, lines };
}

/** Position in `root` where line number `line` begins. */
function lineStart(root: HTMLElement, line: number, lineHeight: number): [Text, number] | null {
  const top = root.getBoundingClientRect().top + line * lineHeight;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  while (walker.nextNode()) {
    const node = walker.currentNode as Text;
    range.selectNodeContents(node);
    const rects = range.getClientRects();
    const last = rects[rects.length - 1];
    if (!last || last.top + last.height / 2 < top) continue;
    // Lines only move down, so the first character past the boundary can be found by bisection.
    let low = 0;
    let high = node.length - 1;
    while (low < high) {
      const mid = (low + high) >> 1;
      range.setStart(node, mid);
      range.setEnd(node, mid + 1);
      const r = range.getBoundingClientRect();
      // Collapsed spaces at a line end have no box; they belong to the line above.
      if (r.height === 0 || r.top + r.height / 2 < top) low = mid + 1;
      else high = mid;
    }
    return [node, low];
  }
  return null;
}

/** Divides a paragraph block before each of the given lines. Must run while the block is still measured. */
function splitBlock(b: Block, at: number[]): HTMLElement[] {
  const text = b.text!;
  const lineHeight = parseFloat(getComputedStyle(text).lineHeight);
  const points = at.map((line) => lineStart(text, line, lineHeight));
  const parts: HTMLElement[] = [];
  const path = text === b.el ? [] : text.parentElement === b.el ? [0] : [0, 1];
  // Work backwards so earlier positions stay valid.
  for (let i = points.length - 1; i >= 0; i--) {
    const p = points[i];
    if (!p) continue;
    const range = document.createRange();
    range.setStart(p[0], p[1]);
    range.setEnd(text, text.childNodes.length);
    const tail = range.extractContents();
    const copy = b.el.cloneNode(true) as HTMLElement;
    const target = path.reduce<Element>((el, n) => el.children[n]!, copy);
    target.replaceChildren(tail);
    copy.querySelector('.mark')?.replaceChildren();
    parts.unshift(copy);
  }
  parts.unshift(b.el);
  if (getComputedStyle(text).textAlign === 'justify') {
    for (const el of parts.slice(0, -1)) path.reduce<Element>((e, n) => e.children[n]!, el).classList.add('flush');
  }
  return parts;
}

function assemble(m: Measured, cjk: string | null): HTMLElement[] {
  const { geo, view } = m;
  const d = view.design;

  // Divide paragraphs first, while everything is still laid out in the measuring element.
  const place = (blocks: Block[], result: Pagination) => {
    const cuts = new Map<number, number[]>();
    for (const p of result.frames.flat()) if (p.from > 0) cuts.set(p.item, [...(cuts.get(p.item) ?? []), p.from]);
    const parts = new Map([...cuts].map(([i, at]) => [i, splitBlock(blocks[i]!, at)]));
    return (p: Piece): HTMLElement | undefined =>
      parts.has(p.item)
        ? parts.get(p.item)![p.from === 0 ? 0 : cuts.get(p.item)!.indexOf(p.from) + 1]
        : blocks[p.item]!.el;
  };
  const mainPiece = place(m.main, m.mainPages);
  const sidePiece = place(m.side, m.sidePages);

  const frame = (
    pieces: Piece[],
    blocks: Block[],
    get: (p: Piece) => HTMLElement | undefined,
    x: number,
    width: number,
    top: number,
    cls = '',
  ) => {
    const el = h('div', `rs-frame ${cls}`);
    el.style.cssText = `left:${x}px;top:${top}px;width:${width}px`;
    if (cls) sideColors(el, view, cjk);
    pieces.forEach((p, i) => {
      const piece = get(p);
      if (!piece) return;
      piece.style.marginTop = i > 0 && p.from === 0 ? `${blocks[p.item]!.gap}px` : '0';
      el.append(piece);
    });
    return el;
  };

  return Array.from({ length: m.pages }, (_, n) => {
    const page = pageElement(view, geo, cjk);
    page.dataset.page = String(n + 1);
    if (geo.sideFill) {
      const fill = h('div', 'rs-sidefill');
      fill.style.cssText = `left:${geo.sideFill.x}px;width:${geo.sideFill.width}px`;
      page.append(fill);
    }
    const top = n === 0 ? m.firstTop : geo.top;
    if (n === 0 && m.header) page.append(m.header);
    const main = geo.main.map((f, i) =>
      frame(m.mainPages.frames[n * geo.main.length + i] ?? [], m.main, mainPiece, f.x, f.width, top),
    );
    const side = geo.side
      ? [frame(m.sidePages.frames[n] ?? [], m.side, sidePiece, geo.side.x, geo.side.width, top, 'rs-side')]
      : [];
    // Reading order follows the name: a side column that holds it comes first.
    page.append(...(headerStyle(d) === 'sidebar' ? [...side, ...main] : [...main, ...side]));
    addRunning(page, view, geo, n + 1, m.pages);
    return page;
  });
}

const RUNNING_SIZE_PX = 8.5 * PX_PER_PT * 1.2;

function addRunning(page: HTMLElement, view: DocView, geo: Geometry, n: number, total: number): void {
  const d = view.design;
  const strip = (top: number, ...cells: string[]) => {
    const el = h('div', 'rs-running', ...cells.map((c) => h('span', '', c)));
    el.style.cssText = `left:${geo.left}px;width:${geo.contentWidth}px;top:${top}px`;
    page.append(el);
  };
  if (d.runningHeader && n > 1 && view.name) strip((geo.top - RUNNING_SIZE_PX) / 2, view.name, '', '');
  const cells = ['', '', ''];
  if (d.pageNumbers !== 'none') cells[['start', 'center', 'end'].indexOf(d.pageNumbers)] = `${n} / ${total}`;
  if (d.footerText.trim()) {
    const slot = cells[0] ? 2 : 0;
    cells[slot] = d.footerText.trim();
  }
  if (cells.some(Boolean)) strip(geo.height - (geo.bottom + RUNNING_SIZE_PX) / 2, ...cells);
}

/** `hint` is the fitting step used last time; typing rarely changes it, which saves repeated measuring. */
export function layoutDocument(doc: ResumeDoc, hint = 0): Layout {
  const design = resolveDesign(doc);
  const cjk = eastAsianFont(docText(doc), doc.lang);
  const limits = fitLimits(design);
  const attempt = (step: number) =>
    measure(buildView(doc, limits && step ? (d) => compress(d, step / FIT_STEPS, limits) : undefined), cjk);

  let step = 0;
  let failed = false;
  let result: Measured | undefined;
  if (limits) {
    const fits = (m: Measured) => m.pages <= limits.pages;
    if (hint > 0) {
      const at = attempt(hint);
      if (fits(at) && !fits(attempt(hint - 1))) step = hint;
    }
    if (!step) {
      result = attempt(0);
      if (!fits(result)) {
        if (fits(attempt(FIT_STEPS))) {
          let low = 0;
          step = FIT_STEPS;
          while (step - low > 1) {
            const mid = (low + step) >> 1;
            if (fits(attempt(mid))) step = mid;
            else low = mid;
          }
        } else failed = true;
      }
    }
  }
  // Each attempt replaces the measuring element, so the chosen one is measured last.
  const m = result && !step && !failed ? result : attempt(step);
  const pages = assemble(m, cjk);
  measureHost().replaceChildren();
  return {
    pages,
    design: m.view.design,
    fit: {
      target: limits?.pages ?? null,
      failed,
      step,
      changes: step ? describeFit(design, m.view.design) : [],
    },
    clipped: m.mainPages.tooTall.length + m.sidePages.tooTall.length,
  };
}
