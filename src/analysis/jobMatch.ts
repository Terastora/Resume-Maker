/** Compares a job description with a resume by terminology only. Runs entirely in the browser. */
import type { ResumeDoc } from '../model/types';
import { entryText } from '../model/view';
import { richText } from '../model/rich';
import { toPlainText } from '../export/text';
import { STOP_WORDS } from './words';

export interface Term {
  term: string;
  count: number;
}

export interface ProfileHit {
  term: string;
  section: string;
  entry: string;
  title: string;
}

export interface JobMatch {
  present: Term[];
  missing: Term[];
  /** Missing terms that do occur in the user's profile. */
  inProfile: ProfileHit[];
}

const MAX_TERMS = 40;
const TOKEN = /[\p{L}\p{N}][\p{L}\p{N}+#]*(?:[./&-][\p{L}\p{N}+#]+)*/gu;

/** Groups simple inflections: "tests", "testing" and "tested" count as "test". */
export function stem(word: string): string {
  const w = word.toLocaleLowerCase();
  if (w.length < 5 || /[^\p{L}]/u.test(w)) return w;
  return w
    .replace(/(ations?|ating|ated|ates?)$/, 'at')
    .replace(/ies$/, 'y')
    .replace(/(sses)$/, 'ss')
    .replace(/(ing|ed|es|s|e)$/, (m, _g, at: number) => (at >= 3 && !(m === 's' && /(ss|us|is)$/.test(w)) ? '' : m))
    .replace(/([^aeiouls])\1$/, '$1');
}

/** Terms such as "C++", "SQL", "Node.js" and "ISO" carry more meaning than ordinary words. */
const isTechnical = (w: string) => /[+#.\d]/.test(w) || /^\p{Lu}{2,}$/u.test(w) || /\p{Ll}\p{Lu}/u.test(w);

export function keyTerms(text: string): Term[] {
  const counts = new Map<string, { term: string; count: number; weight: number }>();
  const add = (key: string, term: string, weight: number) => {
    const t = counts.get(key) ?? { term, count: 0, weight };
    t.count++;
    counts.set(key, t);
  };
  for (const clause of text.split(/[\n.;:!?()•]+(?=\s|$)|[\n;:!?()•,]/)) {
    const words = clause.match(TOKEN) ?? [];
    words.forEach((w, i) => {
      const usable = (x?: string) =>
        !!x && !STOP_WORDS.has(x.toLocaleLowerCase()) && !/^\d+$/.test(x) && (x.length > 2 || isTechnical(x));
      if (!usable(w)) return;
      const name = isTechnical(w) || (i > 0 && /^\p{Lu}/u.test(w)) ? w : w.toLocaleLowerCase();
      add(stem(w), name, isTechnical(w) ? 3 : i > 0 && /^\p{Lu}/u.test(w) ? 2 : 1);
      const next = words[i + 1];
      if (usable(next)) add(`${stem(w)} ${stem(next!)}`, `${w} ${next}`.toLocaleLowerCase(), 1.5);
    });
  }
  const list = [...counts].filter(([key, t]) =>
    key.includes(' ') ? t.count > 1 : t.count > 1 || t.weight > 1 || t.term.length > 4,
  );
  return list
    .sort(([, a], [, b]) => b.count * b.weight - a.count * a.weight || a.term.localeCompare(b.term))
    .slice(0, MAX_TERMS)
    .map(([, { term, count }]) => ({ term, count }));
}

function index(text: string): (term: string) => boolean {
  const joined = ` ${(text.match(TOKEN) ?? []).map(stem).join(' ')} `;
  // "CI/CD" and "front-end" should also match their separate parts.
  const parts = ` ${(text.match(/[\p{L}\p{N}+#]+/gu) ?? []).map(stem).join(' ')} `;
  return (term) => {
    const key = ` ${(term.match(TOKEN) ?? []).map(stem).join(' ')} `;
    return joined.includes(key) || parts.includes(key);
  };
}

export function matchJob(description: string, doc: ResumeDoc, profile?: ResumeDoc): JobMatch {
  const has = index(toPlainText(doc));
  const terms = keyTerms(description);
  const missing = terms.filter((t) => !has(t.term));
  const entries = (profile?.sections ?? []).flatMap((s) => [
    ...s.entries.map((e) => ({
      section: s.id,
      entry: e.id,
      title: e.title || e.subtitle || s.title,
      has: index(entryText(e)),
    })),
    ...(s.text ? [{ section: s.id, entry: '', title: s.title, has: index(richText(s.text)) }] : []),
  ]);
  return {
    present: terms.filter((t) => has(t.term)),
    missing,
    inProfile: missing.flatMap(({ term }) => {
      const hit = entries.find((e) => e.has(term));
      return hit ? [{ term, section: hit.section, entry: hit.entry, title: hit.title }] : [];
    }),
  };
}
