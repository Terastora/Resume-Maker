/** Deterministic writing suggestions. Nothing is rewritten automatically and nothing leaves the browser. */
import { parseRich, runsText } from '../model/rich';
import type { ResumeDoc } from '../model/types';
import type { Finding } from './checks';
import { WEAK_OPENINGS, WORDY } from './words';

interface Bullet {
  text: string;
  section: string;
  entry?: string;
}

const MAX_BULLET_WORDS = 38;
const REPEATED_OPENING = 3;
const PHRASE_LENGTH = 5;

function bullets(doc: ResumeDoc): Bullet[] {
  return doc.sections
    .filter((s) => s.visible)
    .flatMap((s) =>
      s.mode === 'text'
        ? parseRich(s.text)
            .filter((l) => l.kind !== 'p')
            .map((l) => ({ text: runsText(l.runs), section: s.id }))
        : s.entries
            .filter((e) => e.visible)
            .flatMap((e) => parseRich(e.body).map((l) => ({ text: runsText(l.runs), section: s.id, entry: e.id }))),
    );
}

const excerpt = (s: string) => (s.length > 60 ? `${s.slice(0, 57).trimEnd()}…` : s);

export function writingFindings(doc: ResumeDoc): Finding[] {
  const out: Finding[] = [];
  const add = (b: Bullet, id: string, message: string) =>
    out.push({
      id: `${id}:${b.entry ?? b.section}:${b.text.slice(0, 40)}`,
      kind: 'writing',
      severity: 'suggestion',
      message,
      section: b.section,
      ...(b.entry && { entry: b.entry }),
    });
  const all = bullets(doc);
  const openings = new Map<string, Bullet[]>();
  const phrases = new Map<string, Bullet[]>();

  for (const b of all) {
    const lower = b.text.toLocaleLowerCase();
    const words = lower.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? [];
    const weak = WEAK_OPENINGS.find((w) => lower.startsWith(w));
    if (weak) add(b, 'weak', `"${excerpt(b.text)}" opens with "${weak}". Start with what you did.`);
    for (const [phrase, better] of Object.entries(WORDY)) {
      if (new RegExp(`\\b${phrase}\\b`, 'i').test(b.text))
        add(b, `wordy-${phrase}`, `"${phrase}" can be shortened to "${better}".`);
    }
    if (/\b(I|my|me)\b/.test(b.text) && /\b(i|my|me)\b/.test(lower)) {
      add(b, 'pronoun', `"${excerpt(b.text)}" uses a personal pronoun, which resumes usually leave out.`);
    }
    if (words.length > MAX_BULLET_WORDS)
      add(b, 'long', `"${excerpt(b.text)}" has ${words.length} words. Consider splitting it.`);
    if (words[0] && words.length > 3) openings.set(words[0], [...(openings.get(words[0]) ?? []), b]);
    for (const phrase of new Set(
      words.slice(0, 1 - PHRASE_LENGTH || undefined).map((_, i) => words.slice(i, i + PHRASE_LENGTH).join(' ')),
    )) {
      if (phrase.split(' ').length === PHRASE_LENGTH) phrases.set(phrase, [...(phrases.get(phrase) ?? []), b]);
    }
  }
  for (const [word, list] of openings) {
    if (list.length >= REPEATED_OPENING)
      add(list[1]!, 'repeat', `${list.length} lines begin with "${word}". Vary the opening verb.`);
  }
  const reported = new Set<string>();
  for (const [phrase, list] of phrases) {
    // Overlapping phrases describe the same repetition, so each pair of lines is reported once.
    const pair = list
      .slice(0, 2)
      .map((b) => b.text)
      .join('|');
    if (list.length < 2 || reported.has(pair)) continue;
    reported.add(pair);
    add(list[1]!, 'phrase', `The phrase "${phrase}" appears in more than one line.`);
  }

  // Quantities are helpful but not always available, so this is asked once per entry and never filled in.
  for (const s of doc.sections) {
    if (!s.visible || s.mode !== 'entries' || !['experience', 'internships', 'projects', 'leadership'].includes(s.type))
      continue;
    for (const e of s.entries) {
      const lines = parseRich(e.body);
      if (e.visible && lines.length >= 2 && !lines.some((l) => /\d/.test(runsText(l.runs)))) {
        add(
          { text: '', section: s.id, entry: e.id },
          'numbers',
          `"${excerpt(e.title || 'Untitled entry')}" has no figures. If you know a true quantity, such as team size, volume or time saved, include it.`,
        );
      }
    }
  }
  return out;
}
