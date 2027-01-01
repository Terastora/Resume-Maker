/** Turns the document view into flat, measurable blocks. All user text goes through text nodes. */
import { paperSize, type Design } from '../model/design';
import { SKILL_LEVELS } from '../model/sections';
import type { Run } from '../model/rich';
import {
  lineText,
  onSide,
  type ContactView,
  type DocView,
  type EntryView,
  type SectionView,
  type ViewLine,
} from '../model/view';
import { fontStack } from './fonts';

export const PX_PER_PT = 96 / 72;
export const PX_PER_MM = 96 / 25.4;

export interface Block {
  el: HTMLElement;
  /** Space above in CSS pixels. */
  gap: number;
  keepNext: boolean;
  breakBefore: boolean;
  /** The paragraph that may be divided between lines. */
  text?: HTMLElement;
}

export interface Rendered {
  /** Full-width header, or null when it is part of a column. */
  header: HTMLElement | null;
  main: Block[];
  side: Block[];
}

type Child = Node | string | false | null | undefined;

export function h(tag: string, cls = '', ...children: Child[]): HTMLElement {
  const el = document.createElement(tag);
  if (cls) el.className = cls;
  el.append(...children.filter((c): c is Node | string => !!c));
  return el;
}

const px = (pt: number) => pt * PX_PER_PT;

export function designVars(d: Design, cjk: string | null): Record<string, string> {
  const heading = d.fontHeading || d.fontBody;
  const colors = { text: d.textColor, accent: d.accent, muted: d.mutedColor, light: 'var(--line)' };
  return {
    '--font-body': fontStack(d.fontBody, cjk),
    '--font-name': fontStack(d.nameFont || heading, cjk),
    '--font-section': fontStack(d.headingFont || heading, cjk),
    '--size': `${d.fontSize}pt`,
    '--weight': d.fontWeight,
    '--leading': String(d.lineHeight),
    '--tracking': `${d.letterSpacing}pt`,
    '--align': d.textAlign,
    '--text': d.textColor,
    '--muted': d.mutedColor,
    '--accent': d.accent,
    '--line': `color-mix(in srgb, ${d.textColor} 22%, ${d.pageColor})`,
    '--line-strong': `color-mix(in srgb, ${d.textColor} 55%, ${d.pageColor})`,
    '--header-align': d.headerAlign,
    '--name-size': `${d.nameSize}pt`,
    '--name-weight': d.nameWeight,
    '--name-case': d.nameCase,
    '--name-tracking': `${d.nameSpacing}pt`,
    '--name-color': d.nameColor === 'accent' ? d.accent : d.textColor,
    '--headline-size': `${d.headlineSize}pt`,
    '--headline-case': d.headlineCase,
    '--headline-tracking': d.headlineCase === 'uppercase' ? '0.08em' : `${d.letterSpacing}pt`,
    '--photo': `${d.photoSize}mm`,
    '--heading-size': `${d.headingSize}pt`,
    '--heading-weight': d.headingWeight,
    '--heading-align': d.headingAlign,
    '--heading-case': d.headingCase,
    '--heading-tracking': `${d.headingSpacing}pt`,
    '--heading-color': colors[d.headingColor],
    '--divider': `${d.dividerWidth}pt ${d.dividerStyle} ${colors[d.dividerColor]}`,
    '--gutter': `${d.gutter}mm`,
    '--title-weight': d.titleWeight,
    '--indent': `${d.bulletIndent}pt`,
    '--bullet-gap': `${d.bulletGap}pt`,
    '--page': d.pageColor,
    '--side': d.sideColor,
    '--band': d.headerColor,
    '--band-text': d.headerTextColor,
  };
}

/** The square is drawn as a shape because the document fonts have no glyph for it. */
const BULLETS = { disc: '•', dash: '–', square: '', none: '' };

const link = (c: ContactView, cls: string): HTMLElement => {
  if (!c.href) return h('span', cls, c.text);
  const a = h('a', cls, c.text) as HTMLAnchorElement;
  a.href = c.href;
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  // The preview is an editing surface; links must not steal keyboard focus there.
  a.tabIndex = -1;
  return a;
};

const runNode = (r: Run): Node => {
  let node: Node = document.createTextNode(r.text);
  if (r.underline) node = h('u', '', node);
  if (r.italic) node = h('i', '', node);
  if (r.bold) node = h('b', '', node);
  if (r.href) {
    const a = link({ text: '', href: r.href }, '');
    a.append(node);
    node = a;
  }
  return node;
};

const paragraph = (runs: Run[], extra?: string) => h('p', '', ...runs.map(runNode), extra);

export const isSideLayout = (d: Design) => d.layout === 'side-left' || d.layout === 'side-right';

/** The `sidebar` and `main` header arrangements need a side column; without one the header is stacked. */
export const headerStyle = (d: Design): Design['headerStyle'] =>
  (d.headerStyle === 'sidebar' || d.headerStyle === 'main') && !isSideLayout(d) ? 'plain' : d.headerStyle;

export function renderView(view: DocView, cjk: string | null): Rendered {
  const base = { main: designVars(view.design, cjk), side: designVars(onSide(view.design), cjk) };
  const out: Rendered = { header: null, main: [], side: [] };
  addHeader(view, out);
  for (const s of view.sections) addSection(s, out[s.column], base[s.column], cjk);
  return out;
}

/* ---------- header ---------- */

function photoElement(view: DocView): HTMLElement | null {
  const p = view.photo;
  if (!p) return null;
  const img = document.createElement('img');
  img.src = p.src;
  img.alt = '';
  const box = h('div', `rs-photo ${view.design.photoShape}`, img);
  img.dataset.crop = JSON.stringify([p.x, p.y, p.zoom]);
  placePhoto(img);
  return box;
}

/** Positions the crop. Percentages are relative to the square box, so the result scales with it. */
export function placePhoto(img: HTMLImageElement): void {
  const apply = () => {
    const { naturalWidth: w, naturalHeight: t } = img;
    if (!w || !t) return;
    const [x, y, zoom] = JSON.parse(img.dataset.crop!) as [number, number, number];
    const width = (w / Math.min(w, t)) * zoom;
    const height = (t / Math.min(w, t)) * zoom;
    img.style.width = `${width * 100}%`;
    img.style.height = `${height * 100}%`;
    img.style.left = `${(1 - width) * x * 100}%`;
    img.style.top = `${(1 - height) * y * 100}%`;
  };
  if (img.complete && img.naturalWidth) apply();
  else img.addEventListener('load', apply, { once: true });
}

function contactElement(view: DocView, stacked: boolean): HTMLElement | null {
  if (!view.contacts.length) return null;
  const sep = view.design.contactSeparator ? `  ${view.design.contactSeparator}  ` : '    ';
  return h(
    'div',
    `rs-contact${stacked ? ' stacked' : ''}`,
    ...view.contacts.flatMap((c, i) => [!stacked && i > 0 && h('span', 'sep', sep), h('span', 'item', link(c, ''))]),
  );
}

function addHeader(view: DocView, out: Rendered): void {
  const d = view.design;
  const style = headerStyle(d);
  const photo = photoElement(view);
  const name = [h('h1', 'rs-name', view.name || 'Your name'), view.headline && h('div', 'rs-headline', view.headline)];
  const headBlock = (el: HTMLElement): Block => {
    el.dataset.sec = 'header';
    return { el: h('div', 'rs-block', el), gap: 0, keepNext: false, breakBefore: false };
  };
  if (style === 'sidebar') {
    out.side.push(
      headBlock(h('div', 'rs-headbox', photo, h('div', 'rs-headtext', ...name, contactElement(view, true)))),
    );
    return;
  }
  if (style === 'main') {
    out.main.push(headBlock(h('div', 'rs-headbox', h('div', 'rs-headtext', ...name))));
    const contact = contactElement(view, true);
    if (photo || contact) out.side.push(headBlock(h('div', 'rs-headbox', photo, contact)));
    return;
  }
  const split = style === 'split';
  const contact = contactElement(view, split || d.contactLayout === 'stacked');
  const text = h('div', 'rs-headtext', ...name, !split && contact);
  const rule = d.headerRule === 'none' ? '' : ` rule-${d.headerRule}`;
  const el = h(
    'header',
    `rs-header ${style}${rule}${d.photoPosition === 'end' ? ' end' : ''}`,
    photo,
    text,
    split && contact,
  );
  el.dataset.sec = 'header';
  out.header = el;
}

/** Replaces separators that fall between lines with a line break. */
export function trimSeparators(root: HTMLElement): void {
  for (const sep of root.querySelectorAll<HTMLElement>('.rs-contact .sep')) {
    const [before, after] = [sep.previousElementSibling, sep.nextElementSibling] as HTMLElement[];
    if (after!.offsetTop > before!.offsetTop + before!.offsetHeight / 2) sep.replaceWith(document.createElement('br'));
  }
}

/* ---------- sections ---------- */

const HEADING_GAP_RATIO = 0.3;
const MIN_HEADING_GAP_PT = 2;
const HEAD_TO_BODY_PT = 1.5;
const KEEP_LIST_TOGETHER = 5;

function addSection(s: SectionView, flow: Block[], base: Record<string, string>, cjk: string | null): void {
  const narrow = s.column === 'side';
  const aside = s.design.headingPlacement === 'side' && s.design.layout === 'single';
  const start = flow.length;

  const push = (el: HTMLElement, gapPt: number, d: Design, o: Partial<Block> & { entry?: string } = {}): Block => {
    const { entry, ...rest } = o;
    const box = h('div', 'rs-block', el);
    box.dataset.sec = s.id;
    if (entry) box.dataset.entry = entry;
    for (const [k, v] of Object.entries(designVars(d, cjk))) {
      if (base[k] !== v) box.style.setProperty(k, v);
    }
    inheritText(box, d);
    const block: Block = { el: box, gap: px(gapPt), keepNext: false, breakBefore: false, ...rest };
    flow.push(block);
    return block;
  };

  let firstGap = s.design.sectionGap;
  if (s.title) {
    const d = s.design;
    const heading = aside
      ? h('h2', 'rs-heading aside', h('span', '', s.title))
      : h('h2', `rs-heading${d.divider === 'none' ? '' : ` ${d.divider}`}`, s.title);
    push(heading, d.sectionGap, d, { keepNext: true });
    firstGap = aside ? 0 : Math.max(MIN_HEADING_GAP_PT, d.sectionGap * HEADING_GAP_RATIO);
  }

  const lines = (items: ViewLine[], first: number, d: Design, entry?: string, dated = false) => {
    items.forEach((l, i) => {
      const gap = i === 0 ? first : l.gap ? d.fontSize * 0.5 : l.kind === 'p' ? 0 : d.bulletGap;
      const id = entry ?? l.entryId;
      const p = paragraph(l.runs, l.level ? ` (${l.level})` : undefined);
      const el = l.kind === 'p' ? p : h('div', `rs-li${l.kind === 'ol' ? ' num' : ''}`, mark(l, d), p);
      const block = push(el, gap, d, { text: p, ...(id && { entry: id }) });
      if (dated) block.el.classList.add('dated');
    });
  };

  if (s.entries.length) {
    s.entries.forEach((e, i) => {
      const d = e.design;
      // A left gutter needs room, and side headings already occupy it.
      const place =
        narrow && d.datePlacement !== 'inline'
          ? 'below'
          : aside && d.datePlacement === 'left'
            ? 'right'
            : d.datePlacement;
      const dated = place === 'left';
      const head = entryHead(e, place);
      const gap = i === 0 ? firstGap : d.entryGap;
      if (head) {
        const block = push(head, gap, d, { entry: e.id, keepNext: e.body.length + e.fields.length > 0 });
        block.breakBefore = e.breakBefore;
        if (dated) block.el.classList.add('dated');
      }
      const fields: ViewLine[] = e.fields.map((f) => ({
        kind: 'p',
        gap: false,
        runs: [...(f.label ? [{ text: `${f.label}: ` }] : []), { text: f.value }],
      }));
      const body = [...fields, ...e.body];
      const from = flow.length;
      lines(body, head ? HEAD_TO_BODY_PT : gap, d, e.id, dated);
      if (!head && flow[from]) flow[from].breakBefore = e.breakBefore;
      // The last item never starts a page alone.
      if (flow.length - from > 1) flow.at(-2)!.keepNext = true;
    });
  } else if (s.isList) {
    const from = flow.length;
    addList(s, firstGap, push, lines);
    // A short list reads as one unit, so it moves to the next page whole.
    if (flow.length - from <= KEEP_LIST_TOGETHER) for (const b of flow.slice(from, -1)) b.keepNext = true;
  } else {
    lines(s.lines, firstGap, s.design);
  }

  if (s.breakBefore && flow[start]) flow[start].breakBefore = true;
}

/** Properties read through inheritance must be restated where a section overrides them. */
function inheritText(box: HTMLElement, d: Design): void {
  const changed = (name: string) => box.style.getPropertyValue(name);
  if (changed('--font-body')) box.style.fontFamily = 'var(--font-body)';
  if (changed('--size')) box.style.fontSize = 'var(--size)';
  if (changed('--weight')) box.style.fontWeight = d.fontWeight;
  if (changed('--leading')) box.style.lineHeight = 'var(--leading)';
  if (changed('--tracking')) box.style.letterSpacing = 'var(--tracking)';
  if (changed('--text')) box.style.color = 'var(--text)';
}

const mark = (l: ViewLine, d: Design) =>
  l.kind === 'ol'
    ? h('span', 'mark', `${l.n}.`)
    : h('span', 'mark', BULLETS[d.bullet] || (d.bullet === 'square' && h('span', 'square')));

/** Joins present values with separators. */
function joined(parts: (HTMLElement | false | '' | undefined)[], sep: string): Child[] {
  return parts.filter((p): p is HTMLElement => !!p).flatMap((p, i) => (i ? [sep, p] : [p]));
}

function entryHead(e: EntryView, place: Design['datePlacement']): HTMLElement | null {
  const d = e.design;
  const { orgFirst } = e;
  const sub = `rs-sub ${d.subtitleStyle}`;
  const lead = orgFirst ? h('h3', '', e.subtitle) : e.title && h('h3', '', e.title);
  const second = orgFirst ? e.title && h('span', sub, e.title) : e.subtitle && h('span', sub, e.subtitle);
  const place2 = e.location && h('span', 'rs-meta', e.location);
  const url = e.url && link(e.url, 'rs-url');
  const level = e.level && h('span', 'rs-meta', e.level);
  const date = e.dates && h('div', 'rs-date', e.dates);

  const rows: Child[] = [];
  const lead2 = h('div', '');
  if (d.entryLayout === 'inline') {
    lead2.append(...(joined([lead, second, place2, level, url] as HTMLElement[], ', ') as Node[]));
  } else if (lead) {
    lead2.append(lead);
    if (orgFirst && place2) lead2.append(', ', place2);
  }
  if (date && place === 'inline' && lead2.hasChildNodes()) {
    const inline = h('span', 'rs-date', e.dates);
    lead2.append(' (', inline, ')');
  }
  const first = lead2.hasChildNodes() ? lead2 : null;
  const rest =
    d.entryLayout === 'inline' ? [] : joined([second, !orgFirst && place2, level, url] as HTMLElement[], ', ');
  const second2 = rest.length ? h('div', '', ...rest) : null;
  if (date && place === 'right') {
    rows.push(h('div', 'rs-row', first ?? second2 ?? h('div', ''), date), first && second2);
  } else {
    rows.push(
      first,
      second2,
      date && (place === 'below' || place === 'left' || (place === 'inline' && !first)) && date,
    );
  }
  return rows.some(Boolean) ? h('div', 'rs-entryhead', ...rows) : null;
}

/* ---------- short lists ---------- */

const LEVEL_IN_TEXT = /^(.*?)\s+[—–-]\s+(.+)$/;

function addList(
  s: SectionView,
  firstGap: number,
  push: (el: HTMLElement, gapPt: number, d: Design, o?: Partial<Block> & { entry?: string }) => Block,
  lines: (items: ViewLine[], first: number, d: Design) => void,
): void {
  const d = s.design;
  const labelled = s.lines.some((l) => l.runs.length > 1 && l.runs[0]!.bold);
  // "Group: a, b" lines lose their meaning when run together.
  const style = d.listStyle === 'inline' && labelled ? 'lines' : d.listStyle;
  switch (style) {
    case 'inline': {
      const runs = s.lines.flatMap((l, i): Run[] => [
        ...(i ? [{ text: ' · ' }] : []),
        ...l.runs,
        ...(l.level ? [{ text: ` (${l.level})` }] : []),
      ]);
      const p = paragraph(runs);
      push(p, firstGap, d, { text: p });
      break;
    }
    case 'chips': {
      const tags = (items: string[]) => h('div', 'rs-chips', ...items.map((t) => h('span', '', t)));
      if (!labelled) {
        // A single line separated by commas is a list as well.
        const only = s.lines.length === 1 && !s.lines[0]!.entryId ? lineText(s.lines[0]!).split(/\s*[,;]\s*/) : [];
        push(tags(only.length > 1 ? only.filter(Boolean) : s.lines.map(lineText)), firstGap, d);
        break;
      }
      s.lines.forEach((l, i) => {
        const [label, ...rest] = l.runs;
        const items = rest
          .map((r) => r.text)
          .join('')
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean);
        push(h('p', '', h('b', '', label!.text)), i ? d.entryGap / 2 : firstGap, d, { keepNext: items.length > 0 });
        if (items.length) push(tags(items), 1.5, d);
      });
      break;
    }
    case 'columns':
      push(
        h(
          'div',
          'rs-columns',
          ...s.lines.map((l) =>
            h('div', 'rs-li', mark({ ...l, kind: 'ul' }, d), paragraph(l.runs, l.level && ` (${l.level})`)),
          ),
        ),
        firstGap,
        d,
      );
      break;
    case 'bars':
      s.lines.forEach((l, i) => {
        const m = l.level ? [l.runs.map((r) => r.text).join(''), l.level] : LEVEL_IN_TEXT.exec(lineText(l))?.slice(1);
        const rank = m ? SKILL_LEVELS.findIndex((x) => x.toLowerCase() === m[1]!.toLowerCase()) + 1 : 0;
        const gap = i ? d.bulletGap : firstGap;
        const entry = l.entryId ? { entry: l.entryId } : {};
        if (!rank) {
          lines([{ ...l, kind: 'p', gap: false }], gap, d);
          return;
        }
        const fill = h('i');
        fill.style.width = `${(rank / SKILL_LEVELS.length) * 100}%`;
        push(
          h('div', 'rs-level', h('span', '', `${m![0]} `, h('span', 'rs-meta', m![1])), h('div', 'rs-track', fill)),
          gap,
          d,
          entry,
        );
      });
      break;
    case 'bullets':
      lines(
        s.lines.map((l) => ({ ...l, kind: l.kind === 'p' ? 'ul' : l.kind })),
        firstGap,
        d,
      );
      break;
    case 'lines':
      lines(
        s.lines.map((l) => ({ ...l, kind: 'p' })),
        firstGap,
        d,
      );
  }
}

/* ---------- page geometry ---------- */

export interface Geometry {
  width: number;
  height: number;
  top: number;
  bottom: number;
  left: number;
  contentWidth: number;
  columnGap: number;
  /** Frame rectangles of the main flow on one page, as x and width. */
  main: { x: number; width: number }[];
  side: { x: number; width: number } | null;
  /** Colored area behind the side column. */
  sideFill: { x: number; width: number } | null;
}

export function geometry(d: Design): Geometry {
  const paper = paperSize(d);
  const mm = (n: number) => n * PX_PER_MM;
  const width = mm(paper.width);
  const left = mm(d.marginLeft);
  const contentWidth = Math.max(mm(40), width - left - mm(d.marginRight));
  const columnGap = mm(d.columnGap);
  const g: Geometry = {
    width,
    height: mm(paper.height),
    top: mm(d.marginTop),
    bottom: mm(d.marginBottom),
    left,
    contentWidth,
    columnGap,
    main: [{ x: left, width: contentWidth }],
    side: null,
    sideFill: null,
  };
  if (d.layout === 'two-equal') {
    const w = (contentWidth - columnGap) / 2;
    g.main = [
      { x: left, width: w },
      { x: left + w + columnGap, width: w },
    ];
  } else if (isSideLayout(d)) {
    const sideWidth = (contentWidth * d.sideWidth) / 100;
    const mainWidth = contentWidth - sideWidth - columnGap;
    const isLeft = d.layout === 'side-left';
    g.side = { x: isLeft ? left : left + mainWidth + columnGap, width: sideWidth };
    g.main = [{ x: isLeft ? left + sideWidth + columnGap : left, width: mainWidth }];
    if (d.sideColor.toLowerCase() !== d.pageColor.toLowerCase()) {
      const fill = (isLeft ? left : width - left - contentWidth) + sideWidth + columnGap / 2;
      g.sideFill = { x: isLeft ? 0 : width - fill, width: fill };
    }
  } else if (d.headingPlacement === 'side') {
    const gutter = mm(d.gutter);
    g.main = [{ x: left + gutter, width: contentWidth - gutter }];
  }
  return g;
}
