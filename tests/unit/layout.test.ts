import { describe, expect, it } from 'vitest';
import { BASE_DESIGN, DESIGN_KEYS, PROPS, paperSize, validateDesign, validateProp } from '../../src/model/design';
import { contrast, readable } from '../../src/model/color';
import { SECTION_TYPES } from '../../src/model/sections';
import { sampleDoc } from '../../src/model/sample';
import { buildView } from '../../src/model/view';
import { compress, fitLimits } from '../../src/render/fit';
import { paginate, paginateBalanced, type Item, type Pagination } from '../../src/render/paginate';
import { TEMPLATES, resolveDesign } from '../../src/templates';

const item = (o: Partial<Item> = {}): Item => ({
  height: 20,
  gap: 0,
  keepNext: false,
  breakBefore: false,
  lines: 1,
  ...o,
});
const page = () => 100;

/** Every line of every item must appear exactly once and in order. */
function expectComplete(items: Item[], r: Pagination) {
  const lines = r.frames
    .flat()
    .flatMap((p) => Array.from({ length: p.to - p.from }, (_, i) => `${p.item}:${p.from + i}`));
  expect(lines).toEqual(items.flatMap((x, n) => Array.from({ length: x.lines }, (_, i) => `${n}:${i}`)));
}

describe('pagination', () => {
  it('fills pages in order and ignores gaps at the top', () => {
    const items = Array.from({ length: 7 }, () => item({ gap: 10 }));
    const r = paginate(items, page);
    expect(r.frames.map((f) => f.length)).toEqual([3, 3, 1]);
    expectComplete(items, r);
  });

  it('never leaves a heading or entry title alone at the bottom', () => {
    const items = [
      item({ height: 70 }),
      item({ height: 10, keepNext: true }),
      item({ height: 10, keepNext: true }),
      item({ height: 20 }),
    ];
    expect(paginate(items, page).frames.map((f) => f.map((p) => p.item))).toEqual([[0], [1, 2, 3]]);
  });

  it('divides long paragraphs with at least two lines on each side', () => {
    const items = [item({ height: 85 }), item({ height: 60, lines: 6 })];
    const moved = paginate(items, page);
    expect(moved.frames[1]).toEqual([{ item: 1, from: 0, to: 6 }]);
    const split = paginate([item({ height: 65 }), item({ height: 40, lines: 4 })], page);
    expect(split.frames).toEqual([
      [
        { item: 0, from: 0, to: 1 },
        { item: 1, from: 0, to: 2 },
      ],
      [{ item: 1, from: 2, to: 4 }],
    ]);
  });

  it('spreads a paragraph longer than a page over several pages', () => {
    const items = [item({ height: 1000, lines: 100 }), item()];
    const r = paginate(items, page);
    expect(r.frames.length).toBe(11);
    expect(r.tooTall).toEqual([]);
    expectComplete(items, r);
  });

  it('reports an indivisible block taller than the page and continues', () => {
    const items = [item(), item({ height: 300 }), item()];
    const r = paginate(items, page);
    expect(r.tooTall).toEqual([1]);
    expectComplete(items, r);
  });

  it('honours manual breaks without creating empty pages', () => {
    expect(paginate([item({ breakBefore: true }), item({ breakBefore: true })], page).frames).toHaveLength(2);
    expect(paginate([item(), item({ breakBefore: true })], page, 2).frames.map((f) => f.length)).toEqual([1, 0, 1]);
  });

  it('balances the last page of a two-column layout', () => {
    const items = Array.from({ length: 6 }, () => item({ height: 10 }));
    expect(paginateBalanced(items, page, 2).frames.map((f) => f.length)).toEqual([3, 3]);
  });

  it('keeps all content for many random documents', () => {
    let seed = 7;
    const random = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let run = 0; run < 500; run++) {
      const items = Array.from({ length: 1 + random(40) }, () => {
        const lines = random(3) ? 1 : 1 + random(30);
        return item({
          lines,
          height: lines * 10 + random(5),
          gap: random(12),
          keepNext: !random(4),
          breakBefore: !random(15),
        });
      });
      const perPage = 1 + random(2);
      expectComplete(
        items,
        paginate(items, (f) => (f === 0 ? 60 : 100), perPage),
      );
      expectComplete(items, paginateBalanced(items, page, perPage));
    }
  });
});

describe('page fitting', () => {
  const design = { ...BASE_DESIGN, lengthMode: 'prefer1' as const };
  it('never goes below the limits and tightens spacing before type', () => {
    const limits = fitLimits(design)!;
    const half = compress(design, 0.5, limits);
    expect(half.fontSize).toBe(design.fontSize);
    expect(half.sectionGap).toBeLessThan(design.sectionGap);
    const full = compress(design, 1, limits);
    expect(full.fontSize).toBeGreaterThanOrEqual(limits.fontSize);
    expect(full.lineHeight).toBeGreaterThanOrEqual(limits.lineHeight);
    expect(full.marginLeft).toBeGreaterThanOrEqual(limits.margin);
  });
  it('does not enlarge values that are already small', () => {
    const small = { ...design, fontSize: 8, marginTop: 5 };
    expect(compress(small, 1, fitLimits(design)!)).toMatchObject({ fontSize: 8, marginTop: 5 });
  });
});

describe('design registry', () => {
  it('has valid defaults', () => {
    for (const k of DESIGN_KEYS) expect(validateProp(k, PROPS[k].default), k).toBe(PROPS[k].default);
  });
  it('clamps and rejects', () => {
    const rejected: string[] = [];
    expect(
      validateDesign({ fontSize: 900, accent: 'url(x)', paper: 'a9', __proto__: 1, constructor: 1 }, rejected),
    ).toEqual({ fontSize: 16 });
    expect(rejected).toEqual(['accent', 'paper', 'constructor']);
  });
  it('swaps paper sides in landscape', () => {
    expect(paperSize({ ...BASE_DESIGN, orientation: 'landscape' })).toEqual({ width: 297, height: 210 });
  });
});

describe('templates', () => {
  it('have unique ids, valid settings and known sections', () => {
    expect(new Set(TEMPLATES.map((t) => t.id)).size).toBe(TEMPLATES.length);
    for (const t of TEMPLATES) {
      const rejected: string[] = [];
      expect(validateDesign(t.design, rejected)).toEqual(t.design);
      expect(rejected).toEqual([]);
      for (const s of t.sideSections) expect(SECTION_TYPES).toContain(s);
      if (t.machineReadable) expect(t.design.layout ?? 'single').toBe('single');
    }
  });
  it('use readable colors', () => {
    for (const t of TEMPLATES) {
      const d = resolveDesign({ template: t.id, design: {} });
      for (const c of [d.textColor, d.mutedColor, d.accent])
        expect(contrast(c, d.pageColor), `${t.id} ${c}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(readable(d.accent, d.sideColor, d.sideTextColor), d.sideColor)).toBeGreaterThanOrEqual(4.5);
    }
  });
  it('never lose sections when switching', () => {
    for (const t of TEMPLATES) expect(buildView(sampleDoc({ template: t.id })).sections, t.id).toHaveLength(7);
  });
});

it('applies section over document over template settings', () => {
  const doc = sampleDoc({ template: 'academic', design: { headingSize: 14 } });
  doc.sections[0]!.style = { headingSize: 18 };
  const [first, second] = buildView(doc).sections;
  expect([first!.design.headingSize, second!.design.headingSize, second!.design.fontBody]).toEqual([
    18,
    14,
    'Source Serif 4',
  ]);
});
