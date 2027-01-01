/** Converts between the stored rich text string and editable DOM. Only known elements are ever created. */
import { parseRich, safeUrl, serializeRuns, type Run } from '../../model/rich';

const inline = (r: Run): Node => {
  let node: Node = document.createTextNode(r.text);
  const wrap = (tag: string) => {
    const el = document.createElement(tag);
    el.append(node);
    node = el;
    return el;
  };
  if (r.underline) wrap('u');
  if (r.italic) wrap('i');
  if (r.bold) wrap('b');
  const href = r.href && safeUrl(r.href);
  if (href) wrap('a').setAttribute('href', href);
  return node;
};

export function toDom(source: string): DocumentFragment {
  const out = document.createDocumentFragment();
  let list: HTMLElement | null = null;
  for (const line of parseRich(source)) {
    if (line.gap && line.kind === 'p') {
      const blank = document.createElement('p');
      blank.append(document.createElement('br'));
      out.append(blank);
    }
    if (line.kind === 'p') {
      list = null;
      const p = document.createElement('p');
      p.append(...line.runs.map(inline));
      out.append(p);
      continue;
    }
    if (!list || list.tagName.toLowerCase() !== line.kind || line.gap) {
      list = document.createElement(line.kind);
      out.append(list);
    }
    const li = document.createElement('li');
    li.append(...line.runs.map(inline));
    list.append(li);
  }
  return out;
}

const BLOCKS = new Set(['P', 'DIV', 'LI', 'UL', 'OL', 'H1', 'H2', 'H3', 'H4', 'BLOCKQUOTE']);

export function fromDom(root: Node): string {
  const lines: { prefix: string; runs: Run[] }[] = [];
  let current: { prefix: string; runs: Run[] } | null = null;
  const start = (prefix: string) => {
    current = { prefix, runs: [] };
    lines.push(current);
  };

  const visit = (node: Node, format: Omit<Run, 'text'>) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const text = (node.nodeValue ?? '').replace(/[\n\t\u00a0]/g, ' ').replace(/\u200b/g, '');
      if (!text) return;
      if (!current) start('');
      const last = current!.runs.at(-1);
      const same =
        last &&
        !!last.bold === !!format.bold &&
        !!last.italic === !!format.italic &&
        !!last.underline === !!format.underline;
      if (same && last.href === format.href) last.text += text;
      else current!.runs.push({ text, ...format });
      return;
    }
    if (!(node instanceof HTMLElement)) return;
    const tag = node.tagName;
    if (tag === 'BR') {
      // A break that ends its block only keeps an empty line open.
      if (node.nextSibling || !current) start('');
      return;
    }
    const style = node.style;
    const next = {
      ...format,
      ...((tag === 'B' || tag === 'STRONG' || Number(style.fontWeight) >= 600 || style.fontWeight === 'bold') && {
        bold: true,
      }),
      ...((tag === 'I' || tag === 'EM' || style.fontStyle === 'italic') && { italic: true }),
      ...((tag === 'U' || style.textDecorationLine.includes('underline')) && { underline: true }),
      ...(tag === 'A' && { href: node.getAttribute('href') ?? '' }),
    };
    if (!BLOCKS.has(tag)) {
      node.childNodes.forEach((c) => visit(c, next));
      return;
    }
    if (tag === 'UL' || tag === 'OL') {
      // A list after a paragraph starts directly below it; two lists in a row need a blank line between them.
      if (/^(UL|OL)$/.test(node.previousElementSibling?.tagName ?? '')) lines.push({ prefix: '', runs: [] });
      [...node.children].forEach((li, i) => {
        start(tag === 'UL' ? '- ' : `${i + 1}. `);
        li.childNodes.forEach((c) => visit(c, next));
      });
    } else if (node.querySelector('ul,ol,p,div')) {
      node.childNodes.forEach((c) => visit(c, next));
    } else {
      start('');
      node.childNodes.forEach((c) => visit(c, next));
    }
    current = null;
  };
  root.childNodes.forEach((c) => visit(c, {}));
  return lines
    .map((l) => l.prefix + serializeRuns(l.runs).trim())
    .map((l) => (/^(- |\d+\. )$/.test(l) ? '' : l))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
