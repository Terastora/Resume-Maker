/**
 * Finds the font file the browser used for a character, by reading the page's own @font-face rules.
 * The PDF therefore embeds exactly the fonts shown in the preview.
 */
export interface Face {
  family: string;
  weight: number;
  italic: boolean;
  ranges: [number, number][];
  url: string;
}

const unquote = (s: string) => s.trim().replace(/^['"]|['"]$/g, '');

function parseRanges(value: string): [number, number][] {
  if (!value) return [[0, 0x10ffff]];
  return value.split(',').map((part) => {
    const [a, b] = part.trim().replace(/^U\+/i, '').split('-');
    return [parseInt(a!.replace(/\?/g, '0'), 16), parseInt((b ?? a!).replace(/\?/g, 'F'), 16)];
  });
}

export function collectFaces(): Face[] {
  const faces: Face[] = [];
  const visit = (rules: CSSRuleList, base: string) => {
    for (const rule of rules) {
      if (rule instanceof CSSImportRule && rule.styleSheet)
        visit(rule.styleSheet.cssRules, rule.styleSheet.href ?? base);
      if (!(rule instanceof CSSFontFaceRule)) continue;
      const get = (name: string) => rule.style.getPropertyValue(name);
      const url = /url\((['"]?)(.+?)\1\)/.exec(get('src'))?.[2];
      if (!url) continue;
      faces.push({
        family: unquote(get('font-family')),
        weight: parseInt(get('font-weight'), 10) || 400,
        italic: get('font-style') === 'italic',
        ranges: parseRanges(get('unicode-range')),
        url: new URL(url, base).href,
      });
    }
  };
  for (const sheet of document.styleSheets) {
    try {
      visit(sheet.cssRules, sheet.href ?? document.baseURI);
    } catch {
      // Style sheets injected by browser extensions can be unreadable; they hold no document fonts.
    }
  }
  return faces;
}

export const parseStack = (fontFamily: string): string[] => fontFamily.split(',').map(unquote);

/** Candidate faces for a character in CSS matching order: family first, then style, then nearest weight. */
export function matchFaces(faces: Face[], stack: string[], weight: number, italic: boolean, codePoint: number): Face[] {
  return stack.flatMap((family) => {
    const covering = faces.filter(
      (f) => f.family === family && f.ranges.some(([a, b]) => codePoint >= a && codePoint <= b),
    );
    const styled = covering.filter((f) => f.italic === italic);
    const pool = styled.length ? styled : covering;
    const distance = (f: Face) => {
      const d = f.weight - weight;
      // Above 500 heavier faces win ties, otherwise lighter ones do.
      return d === 0 ? 0 : (d > 0 === weight > 500 ? 0 : 1000) + Math.abs(d);
    };
    return [...pool].sort((a, b) => distance(a) - distance(b)).slice(0, 1);
  });
}
