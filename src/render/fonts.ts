import { FONTS, type Design } from '../model/design';
import type { ResumeDoc } from '../model/types';

/** Large East Asian fonts load only when a document contains matching characters. */
const loaders: Record<string, () => Promise<unknown>> = {
  'Noto Sans JP': () =>
    Promise.all([import('@fontsource/noto-sans-jp/400.css'), import('@fontsource/noto-sans-jp/700.css')]),
  'Noto Sans SC': () =>
    Promise.all([import('@fontsource/noto-sans-sc/400.css'), import('@fontsource/noto-sans-sc/700.css')]),
  'Noto Sans KR': () =>
    Promise.all([import('@fontsource/noto-sans-kr/400.css'), import('@fontsource/noto-sans-kr/700.css')]),
};

const KANA = /[\u3040-\u30ff]/;
const HANGUL = /[\u1100-\u11ff\uac00-\ud7af]/;
const HAN = /[\u3400-\u9fff\uf900-\ufaff]/;

/** Han characters are shared between languages, so the document language and neighbouring script decide. */
export function eastAsianFont(text: string, lang: string): string | null {
  if (KANA.test(text)) return 'Noto Sans JP';
  if (HANGUL.test(text)) return 'Noto Sans KR';
  if (!HAN.test(text)) return null;
  return lang.startsWith('ja') ? 'Noto Sans JP' : lang.startsWith('ko') ? 'Noto Sans KR' : 'Noto Sans SC';
}

export const docText = (doc: ResumeDoc): string => JSON.stringify([doc.personal, doc.sections]);

const loaded = new Map<string, Promise<unknown>>();

const load = (family: string): Promise<unknown> => {
  if (!loaded.has(family)) {
    const request = loaders[family]!();
    // A failed download (for example offline) may succeed later, so it is not remembered.
    request.catch(() => loaded.delete(family));
    loaded.set(family, request);
  }
  return loaded.get(family)!;
};

export const fontStack = (family: string, extra: string | null): string =>
  [`'${family}'`, ...(extra ? [`'${extra}'`] : []), FONTS[family] ?? 'sans-serif'].join(', ');

const WEIGHTS = ['400', '600', '700', 'italic 400', 'italic 600', 'italic 700'];

/** Resolves once every face the document may use is ready to measure. Returns false if a font is unavailable. */
export async function ensureFonts(doc: ResumeDoc, design: Design): Promise<boolean> {
  const text = docText(doc);
  const families = new Set<string>();
  for (const style of [design, ...doc.sections.map((s) => s.style)]) {
    for (const key of ['fontBody', 'fontHeading', 'headingFont', 'nameFont'] as const) {
      if (style[key]) families.add(style[key]);
    }
  }
  const extra = eastAsianFont(text, doc.lang);
  try {
    if (extra) {
      await load(extra);
      families.add(extra);
    }
    // Only faces covering characters in `text` are downloaded.
    // Spaces are left out because the Cyrillic and Greek faces claim them too.
    const sample = [...new Set(`${text}•–·|`.replace(/\s/g, ''))].join('');
    await Promise.all(
      [...families].flatMap((f) => WEIGHTS.map((w) => document.fonts.load(`${w} 12px '${f}'`, sample))),
    );
    return true;
  } catch (error) {
    console.warn('A document font could not be loaded.', error);
    return false;
  }
}
