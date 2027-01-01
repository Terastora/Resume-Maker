/**
 * Writes laid-out pages to PDF.
 *
 * The browser has already decided where every line goes, so this module only translates: each line
 * of text becomes real, selectable text at its measured position, and backgrounds, borders and the
 * photograph become vector shapes and an image. There is no second layout that could disagree.
 */
import { resolveDesign } from '../templates';
import type { ResumeDoc } from '../model/types';
import { ensureFonts } from '../render/fonts';
import { layoutDocument } from '../render/layout';
import { collectFaces, matchFaces, parseStack, type Face } from './fontFaces';
import { withStage } from './stage';

export interface PdfOptions {
  grayscale?: boolean;
  photo?: boolean;
  /** 1-based page numbers; all pages when omitted. */
  pages?: number[];
}

export interface PdfResult {
  blob: Blob;
  pageCount: number;
}

/** Characters no bundled font can draw, or scripts that need shaping this exporter does not do. */
export class UnsupportedTextError extends Error {
  constructor(readonly characters: string) {
    super(`These characters cannot be embedded: ${characters}`);
  }
}

const PT = 72 / 96;
/** Hebrew, Arabic, Syriac, Thaana, N'Ko, Indic, Thai, Lao, Tibetan, Myanmar and Khmer. */
const COMPLEX_SCRIPT = /[\u0590-\u08ff\u0900-\u0fff\u1000-\u109f\u1780-\u17ff\ufb1d-\ufdff\ufe70-\ufefc]/u;
const NO_LIGATURES = { liga: false, clig: false, calt: false, dlig: false } as const;

type Pdf = PDFKit.PDFDocument;
type Rgba = [number, number, number, number];

interface TextRun {
  text: string;
  x: number;
  width: number;
  top: number;
  height: number;
  face: Face;
}

/** Elements that become one tagged paragraph or heading. */
const TAGS: [selector: string, tag: string][] = [
  ['h1', 'H1'],
  ['h2', 'H2'],
  ['.rs-entryhead', 'H3'],
  ['.rs-headline, .rs-contact, .rs-li, .rs-chips, .rs-level', 'P'],
  ['p', 'P'],
];

export async function exportPdf(source: ResumeDoc, options: PdfOptions = {}): Promise<PdfResult> {
  const doc = options.photo === false ? { ...source, photo: null } : source;
  await ensureFonts(doc, resolveDesign(doc));
  const layout = layoutDocument(doc);
  const chosen = options.pages ? layout.pages.filter((_, i) => options.pages!.includes(i + 1)) : layout.pages;
  if (!chosen.length) throw new Error('The selected page range contains no pages.');
  const [{ default: PDFDocument }, { default: decompress }] = await Promise.all([
    import('pdfkit'),
    // PDFKit cannot subset compound glyphs in compressed files, so fonts are unpacked first.
    import('woff2-encoder/decompress'),
  ]);

  return withStage(layout.pages, async () => {
    const pdf = new PDFDocument({
      autoFirstPage: false,
      margin: 0,
      compress: true,
      pdfVersion: '1.7',
      tagged: true,
      displayTitle: true,
      lang: doc.lang,
      font: '',
      info: { Title: doc.personal.name ? `${doc.personal.name} – Resume` : doc.name, Author: doc.personal.name },
    });
    const fonts = new FontSet(pdf, decompress);
    await fonts.prepare(chosen);
    const chunks: BlobPart[] = [];
    const finished = new Promise<void>((resolve, reject) => {
      pdf.on('data', (c: Uint8Array<ArrayBuffer>) => chunks.push(c));
      pdf.on('end', resolve);
      pdf.on('error', reject);
    });
    for (const page of chosen) {
      const box = page.getBoundingClientRect();
      pdf.addPage({ size: [box.width * PT, box.height * PT], margin: 0 });
      new PageWriter(pdf, page, fonts, options.grayscale ?? false).write();
    }
    pdf.end();
    await finished;
    return { blob: new Blob(chunks, { type: 'application/pdf' }), pageCount: chosen.length };
  });
}

/* ---------- fonts ---------- */

interface FontkitFont {
  hasGlyphForCodePoint(cp: number): boolean;
}

/** Decompressed font files, kept for the session because exports are often repeated. */
const fontFiles = new Map<string, Promise<Uint8Array>>();

class FontSet {
  private faces = collectFaces();
  private choice = new Map<string, Face>();

  constructor(
    private pdf: Pdf,
    private decompress: (data: ArrayBuffer) => Promise<Uint8Array>,
  ) {}

  private key = (cs: CSSStyleDeclaration, ch: string) => `${cs.fontFamily}|${cs.fontWeight}|${cs.fontStyle}|${ch}`;

  /** Chooses and loads a face for every character, and fails before writing if one has none. */
  async prepare(pages: HTMLElement[]): Promise<void> {
    const wanted = new Map<string, Face[]>();
    const missing = new Set<string>();
    for (const page of pages) {
      const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const cs = getComputedStyle(walker.currentNode.parentElement!);
        for (const ch of transform(walker.currentNode.textContent!, cs)) {
          const key = this.key(cs, ch);
          if (wanted.has(key) || /\s/.test(ch)) continue;
          const stack = parseStack(cs.fontFamily);
          const found = matchFaces(
            this.faces,
            stack,
            Number(cs.fontWeight),
            cs.fontStyle === 'italic',
            ch.codePointAt(0)!,
          );
          wanted.set(key, found);
          if (!found.length || COMPLEX_SCRIPT.test(ch)) missing.add(ch);
        }
      }
    }
    await Promise.all([...new Set([...wanted.values()].flat().map((f) => f.url))].map((url) => this.load(url)));
    for (const [key, candidates] of wanted) {
      const ch = [...key].at(-1)!;
      const face = candidates.find((f) => this.parsed(f).hasGlyphForCodePoint(ch.codePointAt(0)!));
      if (face) this.choice.set(key, face);
      else missing.add(ch);
    }
    if (missing.size) throw new UnsupportedTextError([...missing].slice(0, 20).join(' '));
  }

  private async load(url: string): Promise<void> {
    if (!fontFiles.has(url)) {
      const file = fetch(url).then(async (r) => {
        if (!r.ok) throw new Error(`Font download failed (${r.status}).`);
        return this.decompress(await r.arrayBuffer());
      });
      file.catch(() => fontFiles.delete(url));
      fontFiles.set(url, file);
    }
    this.pdf.registerFont(url, await fontFiles.get(url)!);
  }

  faceFor(cs: CSSStyleDeclaration, ch: string): Face | undefined {
    return this.choice.get(this.key(cs, ch));
  }

  /** Makes a face current. Faces that draw nothing are never written to the file. */
  use(face: Face): void {
    this.pdf.font(face.url);
  }

  private parsed(face: Face): FontkitFont {
    this.pdf.font(face.url);
    return (this.pdf as unknown as { _font: { font: FontkitFont } })._font.font;
  }
}

/* ---------- drawing ---------- */

const transform = (text: string, cs: CSSStyleDeclaration) =>
  cs.textTransform === 'uppercase' ? text.toLocaleUpperCase() : text;

/** Parses the computed forms `rgb(a)` and `color(srgb …)`, the latter produced by color-mix(). */
export function parseColor(value: string): Rgba {
  const n = (value.match(/[\d.]+(?:e-?\d+)?/g) ?? []).map(Number);
  const scale = value.startsWith('color(') ? 255 : 1;
  return [(n[0] ?? 0) * scale, (n[1] ?? 0) * scale, (n[2] ?? 0) * scale, n[3] ?? 1];
}

interface Inline {
  href?: string;
  underline: boolean;
}

class PageWriter {
  private origin: DOMRect;
  private ascents = new Map<string, number>();

  constructor(
    private pdf: Pdf,
    private page: HTMLElement,
    private fonts: FontSet,
    private grayscale: boolean,
  ) {
    this.origin = page.getBoundingClientRect();
  }

  write(): void {
    this.pdf.markContent('Artifact', { type: 'Layout' });
    this.graphics(this.page);
    for (const el of this.page.querySelectorAll<HTMLElement>('.rs-running')) this.text(el, { underline: false });
    this.pdf.endMarkedContent();
    this.tagged(this.page);
  }

  private color(value: string): [PDFKit.Mixins.ColorValue, number] {
    const [r, g, b, a] = parseColor(value);
    if (!this.grayscale) return [[r, g, b].map(Math.round) as [number, number, number], a];
    const y = Math.round(0.2126 * r + 0.7152 * g + 0.0722 * b);
    return [[y, y, y], a];
  }

  private rect(el: Element): [number, number, number, number] {
    const r = el.getBoundingClientRect();
    return [(r.left - this.origin.left) * PT, (r.top - this.origin.top) * PT, r.width * PT, r.height * PT];
  }

  /* backgrounds, borders and images */

  private graphics(el: HTMLElement): void {
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden') return;
    const [x, y, w, t] = this.rect(el);
    const [fill, alpha] = this.color(cs.backgroundColor);
    if (alpha > 0 && w && t) this.pdf.rect(x, y, w, t).fill(fill);
    this.borders(cs, x, y, w, t);
    if (el.classList.contains('rs-photo')) {
      this.photo(el, cs, x, y, w);
      return;
    }
    for (const child of el.children) this.graphics(child as HTMLElement);
  }

  private borders(cs: CSSStyleDeclaration, x: number, y: number, w: number, t: number): void {
    const width = (side: string) =>
      cs.getPropertyValue(`border-${side}-style`) === 'none'
        ? 0
        : parseFloat(cs.getPropertyValue(`border-${side}-width`)) * PT;
    const sides = { top: width('top'), right: width('right'), bottom: width('bottom'), left: width('left') };
    const radius = parseFloat(cs.borderTopLeftRadius) * PT;
    if (sides.top && sides.right && sides.bottom && sides.left) {
      const b = sides.top;
      this.pdf
        .lineWidth(b)
        .undash()
        .roundedRect(x + b / 2, y + b / 2, w - b, t - b, radius)
        .stroke(this.color(cs.borderTopColor)[0]);
      return;
    }
    const line = (side: keyof typeof sides, x1: number, y1: number, x2: number, y2: number) => {
      const b = sides[side];
      if (!b) return;
      const style = cs.getPropertyValue(`border-${side}-style`);
      const color = this.color(cs.getPropertyValue(`border-${side}-color`))[0];
      const draw = (offset: number, thickness: number) => {
        this.pdf.lineWidth(thickness);
        if (style === 'dashed') this.pdf.dash(thickness * 3, { space: thickness * 2 });
        else if (style === 'dotted') this.pdf.dash(thickness, { space: thickness });
        else this.pdf.undash();
        const [dx, dy] = y1 === y2 ? [0, offset] : [offset, 0];
        this.pdf
          .moveTo(x1 + dx, y1 + dy)
          .lineTo(x2 + dx, y2 + dy)
          .stroke(color);
        this.pdf.undash();
      };
      if (style === 'double') {
        draw(-b / 3, b / 3);
        draw(b / 3, b / 3);
      } else draw(0, b);
    };
    line('top', x, y + sides.top / 2, x + w, y + sides.top / 2);
    line('bottom', x, y + t - sides.bottom / 2, x + w, y + t - sides.bottom / 2);
    line('left', x + sides.left / 2, y, x + sides.left / 2, y + t);
    line('right', x + w - sides.right / 2, y, x + w - sides.right / 2, y + t);
  }

  private photo(box: HTMLElement, cs: CSSStyleDeclaration, x: number, y: number, size: number): void {
    const img = box.querySelector('img');
    if (!img?.naturalWidth) return;
    // Crop to the visible square first so hidden parts of the picture never leave the application.
    const PRINT_DPI = 300;
    const pixels = Math.min(Math.round((size / 72) * PRINT_DPI), 1200);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = pixels;
    const ctx = canvas.getContext('2d')!;
    const scale = pixels / box.clientWidth;
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, pixels, pixels);
    ctx.drawImage(
      img,
      img.offsetLeft * scale,
      img.offsetTop * scale,
      img.offsetWidth * scale,
      img.offsetHeight * scale,
    );
    if (this.grayscale) {
      const data = ctx.getImageData(0, 0, pixels, pixels);
      for (let i = 0; i < data.data.length; i += 4) {
        const v = 0.2126 * data.data[i]! + 0.7152 * data.data[i + 1]! + 0.0722 * data.data[i + 2]!;
        data.data.fill(v, i, i + 3);
      }
      ctx.putImageData(data, 0, 0);
    }
    const radius = cs.borderTopLeftRadius.endsWith('%')
      ? size / 2
      : Math.min(size / 2, parseFloat(cs.borderTopLeftRadius) * PT);
    this.pdf.save();
    this.pdf.roundedRect(x, y, size, size, radius).clip();
    this.pdf.image(canvas.toDataURL('image/jpeg', 0.9), x, y, { width: size, height: size });
    this.pdf.restore();
  }

  /* text */

  private tagged(el: HTMLElement): void {
    if (el.classList.contains('rs-running')) return;
    const tag = TAGS.find(([selector]) => el.matches(selector))?.[1];
    if (!tag) {
      for (const child of el.children) this.tagged(child as HTMLElement);
      return;
    }
    if (!el.textContent?.trim()) return;
    const content = this.pdf.markStructureContent(tag);
    this.text(el, { underline: false });
    this.pdf.endMarkedContent();
    this.pdf.addStructure(this.pdf.struct(tag, {}, [content]));
  }

  private text(el: HTMLElement, inherited: Inline): void {
    const cs = getComputedStyle(el);
    if (cs.visibility === 'hidden') return;
    const inline: Inline = {
      underline: inherited.underline || cs.textDecorationLine.includes('underline'),
      ...(inherited.href && { href: inherited.href }),
      ...(el instanceof HTMLAnchorElement && { href: el.href }),
    };
    for (const child of el.childNodes) {
      if (child instanceof Text) this.runs(child, cs).forEach((run) => this.draw(run, cs, inline));
      else if (child instanceof HTMLElement) this.text(child, inline);
    }
  }

  /** Splits a text node where the line or the font changes. */
  private runs(node: Text, cs: CSSStyleDeclaration): TextRun[] {
    const source = node.data;
    const range = document.createRange();
    const measure = (from: number, to: number) => {
      range.setStart(node, from);
      range.setEnd(node, to);
      return range.getBoundingClientRect();
    };
    range.selectNodeContents(node);
    const singleLine = range.getClientRects().length === 1;

    const pieces: { from: number; to: number; face: Face | undefined; top: number }[] = [];
    let current: (typeof pieces)[number] | undefined;
    for (let i = 0; i < source.length;) {
      const ch = String.fromCodePoint(source.codePointAt(i)!);
      const next = i + ch.length;
      const space = /\s/.test(ch);
      const face = space ? undefined : this.fonts.faceFor(cs, [...transform(ch, cs)][0]!);
      const top = singleLine ? 0 : space ? null : measure(i, next).top;
      const sameLine = !current || top === null || Math.abs(top - current.top) < 2;
      if (current && sameLine && (!face || !current.face || face === current.face)) {
        current.to = next;
        current.face ??= face;
      } else {
        current = { from: i, to: next, face, top: top ?? current?.top ?? 0 };
        pieces.push(current);
      }
      i = next;
    }

    const fallback = this.fonts.faceFor(cs, 'a') ?? pieces.find((p) => p.face)?.face;
    return pieces.flatMap((p): TextRun[] => {
      const face = p.face ?? fallback;
      const box = measure(p.from, p.to);
      if (!face || !box.width) return [];
      const raw = transform(source.slice(p.from, p.to), cs);
      return [
        {
          text: cs.whiteSpace === 'pre' ? raw : raw.replace(/\s+/g, ' '),
          x: box.left - this.origin.left,
          width: box.width,
          top: box.top - this.origin.top,
          height: box.height,
          face,
        },
      ];
    });
  }

  /** Distance from the top of a text box to its baseline, as the browser computes it. */
  private ascent(cs: CSSStyleDeclaration): number {
    const font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
    let value = this.ascents.get(font);
    if (value === undefined) {
      const ctx = document.createElement('canvas').getContext('2d')!;
      ctx.font = font;
      value = ctx.measureText('x').fontBoundingBoxAscent;
      this.ascents.set(font, value);
    }
    return value;
  }

  private draw(run: TextRun, cs: CSSStyleDeclaration, inline: Inline): void {
    const { pdf } = this;
    const size = parseFloat(cs.fontSize) * PT;
    const tracking = (parseFloat(cs.letterSpacing) || 0) * PT;
    const x = run.x * PT;
    const baseline = (run.top + this.ascent(cs)) * PT;
    this.fonts.use(run.face);
    pdf.fontSize(size);
    const features = NO_LIGATURES as unknown as PDFKit.Mixins.OpenTypeFeatures[];
    // A space at the end of a wrapped line has no width on screen.
    const natural = (t: string) => pdf.widthOfString(t, { characterSpacing: 0, features }) + tracking * [...t].length;
    const target = run.width * PT;
    const trimmed = run.text.trimEnd();
    const text = Math.abs(natural(trimmed) - target) < Math.abs(natural(run.text) - target) ? trimmed : run.text;
    // Spread the remaining rounding difference so the right edge matches the preview exactly.
    const correction = (target - natural(text)) / Math.max(1, [...text].length);
    const [color] = this.color(cs.color);
    pdf.fillColor(color).text(text, x, baseline, {
      lineBreak: false,
      baseline: 'alphabetic',
      characterSpacing: tracking + correction,
      features,
    });
    if (inline.underline) {
      pdf.rect(x, baseline + size * 0.15, target, size * 0.05).fill(color);
    }
    if (inline.href) pdf.link(x, run.top * PT, target, run.height * PT, inline.href);
  }
}
