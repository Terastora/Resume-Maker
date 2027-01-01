import { describe, expect, it } from 'vitest';
import { formatDate, formatRange, isReversed, parseDate } from '../../src/model/dates';
import { escapeRich, parseRich, richText, safeUrl, serializeRuns } from '../../src/model/rich';
import { parseResumeText } from '../../src/import/textParser';
import { toMarkdown, toPlainText } from '../../src/export/text';
import { sampleDoc } from '../../src/model/sample';

describe('dates', () => {
  it('puts the year first in East Asian languages', () => {
    expect(formatDate('2020-04', 'MMM YYYY', 'ja')).toBe('2020年4月');
    expect(formatDate('2020', 'MMM YYYY', 'ja')).toBe('2020');
  });

  it.each([
    ['2024', '2024'],
    ['2024-05', '2024-05'],
    ['05/2024', '2024-05'],
    ['May 2024', '2024-05'],
    ['Sept. 2024', '2024-09'],
    ['12 May 2024', '2024-05-12'],
    ['May 12, 2024', '2024-05-12'],
    ['2024-13', null],
    ['30 Feb 2024', null],
    ['Spring 2024', null],
    ['', null],
  ])('parses %j as %j', (input, expected) => expect(parseDate(input)).toBe(expected));

  it('never adds precision the user did not give', () => {
    expect(formatDate('2024', 'MMM YYYY')).toBe('2024');
    expect(formatDate('2024-05', 'MMM D, YYYY')).toBe('May 2024');
    expect(formatDate('2024-05-02', 'D MMM YYYY')).toBe('2 May 2024');
    expect(formatDate('Spring 2024', 'YYYY')).toBe('Spring 2024');
  });

  it('follows the document language', () => {
    expect(formatDate('2024-05', 'MMMM YYYY', 'de')).toBe('Mai 2024');
    expect(formatDate('2024-05', 'locale', 'ja')).toBe('2024年5月');
  });

  it('formats ranges', () => {
    const o = { format: 'YYYY', present: 'Present', expected: 'Expected', lang: 'en' };
    const r = (x: object) => formatRange({ start: '', end: '', current: false, expected: false, ...x }, o);
    expect(r({ start: '2020', end: '2022' })).toBe('2020 – 2022');
    expect(r({ start: '2020-01', end: '2020-06' })).toBe('2020');
    expect(r({ start: '2020', current: true })).toBe('2020 – Present');
    expect(r({ end: '2027', expected: true })).toBe('Expected 2027');
  });

  it('compares dates at shared precision', () => {
    expect(isReversed('2024-05', '2024')).toBe(false);
    expect(isReversed('2024-05', '2024-04')).toBe(true);
    expect(isReversed('Spring', '2020')).toBe(false);
  });
});

describe('rich text', () => {
  it('parses nested emphasis, lists and links', () => {
    expect(parseRich('- **a *b*** c\n1. x\n2. y')).toEqual([
      {
        kind: 'ul',
        gap: false,
        runs: [{ text: 'a ', bold: true }, { text: 'b', bold: true, italic: true }, { text: ' c' }],
      },
      { kind: 'ol', n: 1, gap: false, runs: [{ text: 'x' }] },
      { kind: 'ol', n: 2, gap: false, runs: [{ text: 'y' }] },
    ]);
    expect(parseRich('[site](https://a.example)')[0]!.runs).toEqual([{ text: 'site', href: 'https://a.example/' }]);
  });

  it('leaves unmatched markers alone', () => {
    for (const s of ['5 * 3', 'a ** b', 'C__x', '[open', 'f(x) [1]']) expect(richText(s)).toBe(s);
  });

  it('escapes any text so that it reads back unchanged', () => {
    for (const s of ['**x**', '__a__ [b](c)', '- not a list', '1. no', 'back\\slash', '*'])
      expect(richText(escapeRich(s))).toBe(s);
  });

  it('serialises what it parsed', () => {
    for (const s of ['**a** b *c*', '__u__ [l](https://a.example/)', '***both***']) {
      const runs = parseRich(s)[0]!.runs;
      expect(parseRich(serializeRuns(runs))[0]!.runs).toEqual(runs);
    }
  });
});

describe('links', () => {
  it.each([
    'javascript:alert(1)',
    'JaVa\tScript:alert(1)',
    ' data:text/html,x',
    'vbscript:x',
    'file:///c:/x',
    'not a url',
    '',
  ])('refuses %j', (s) => expect(safeUrl(s)).toBeNull());
  it('completes common forms', () => {
    expect(safeUrl('github.com/a')).toBe('https://github.com/a');
    expect(safeUrl('a@b.example')).toBe('mailto:a@b.example');
    expect(safeUrl('tel:+441134960000')).toBe('tel:+441134960000');
    expect(safeUrl('bücher.example')).toBe('https://xn--bcher-kva.example/');
  });
  it('does not turn an unsafe link into an active one', () => {
    expect(parseRich('[x](javascript:alert(1))')[0]!.runs.some((r) => r.href)).toBe(false);
  });
});

describe('text exports', () => {
  it('contains the same facts in plain text and Markdown', () => {
    const doc = sampleDoc();
    const [text, md] = [toPlainText(doc), toMarkdown(doc)];
    for (const s of ['Maren Okafor', 'Halden Freight Systems', 'Mar 2022 – Present', 'Norwegian (professional)']) {
      expect(text).toContain(s);
      expect(md).toContain(s);
    }
    expect(md).toContain('**140 depots**');
    expect(md).toContain('[marenokafor.example](https://marenokafor.example/)');
  });

  it('leaves hidden content out', () => {
    const doc = sampleDoc();
    doc.sections[1]!.entries[0]!.visible = false;
    doc.sections[2]!.visible = false;
    expect(toPlainText(doc)).not.toMatch(/Halden|Tidetable/);
  });
});

describe('importing free text', () => {
  const source = `Maren Okafor
Software engineer
maren@example.com | +44 20 7946 0102 | Leeds, UK | github.com/maren-example

Summary
Builds dependable tools.

Work Experience
Senior Engineer
Halden Freight | March 2022 - Present
• Led the planner rebuild
• Cut run time
Engineer, Northgate   09/2019 – 02/2022
- Built the portal

EDUCATION
BSc Computer Science 2016 - 2019
University of York

Technical Skills:
Python, SQL

Hobbies and travel
`;
  it('finds sections, entries and contact details', () => {
    const d = parseResumeText(source, 'x');
    expect(d.personal).toMatchObject({
      name: 'Maren Okafor',
      headline: 'Software engineer',
      email: 'maren@example.com',
      phone: '+44 20 7946 0102',
      github: 'github.com/maren-example',
      location: 'Leeds, UK',
    });
    expect(d.sections.map((s) => s.type)).toEqual(['summary', 'experience', 'education', 'skills']);
    const [a, b] = d.sections[1]!.entries;
    expect(a).toMatchObject({ title: 'Senior Engineer', subtitle: 'Halden Freight', start: '2022-03', current: true });
    expect(b).toMatchObject({ start: '2019-09', end: '2022-02' });
    expect(d.sections[2]!.entries[0]).toMatchObject({ title: 'BSc Computer Science', subtitle: 'University of York' });
  });

  it('keeps every word, including lines it does not understand', () => {
    const text = toPlainText(parseResumeText(source, 'x')).toLowerCase();
    for (const w of ['dependable', 'planner', 'portal', 'york', 'python', 'hobbies', 'travel'])
      expect(text).toContain(w);
  });

  it('reads back its own Markdown', () => {
    const d = parseResumeText(toMarkdown(sampleDoc()), 'x');
    expect(d.personal.name).toBe('Maren Okafor');
    expect(d.sections.map((s) => s.type)).toEqual(
      expect.arrayContaining(['summary', 'experience', 'education', 'skills']),
    );
  });
});
