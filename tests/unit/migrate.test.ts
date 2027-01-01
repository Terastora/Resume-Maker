import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ImportError, migrate } from '../../src/model/migrate';
import { sampleDoc } from '../../src/model/sample';
import { SCHEMA_VERSION } from '../../src/model/types';
import { toPlainText } from '../../src/export/text';

/** Written by the original application from its own example content. */
const legacy = JSON.parse(readFileSync('tests/fixtures/legacy-v5.json', 'utf8')) as Record<string, unknown>;

describe('files from the original application', () => {
  it('keeps every piece of text', () => {
    const { doc, warnings } = migrate(legacy);
    expect(warnings).toEqual([]);
    // Headings are upper case in plain text.
    const text = toPlainText(doc).replace(/\s+/g, ' ').toLowerCase();
    const collect = (v: unknown): string[] =>
      typeof v === 'string' ? v.split('\n') : v && typeof v === 'object' ? Object.values(v).flatMap(collect) : [];
    const content = [
      legacy.personal,
      legacy.experience,
      legacy.education,
      legacy.projects,
      legacy.simple,
      legacy.custom,
    ];
    const expected = content.flatMap(collect).filter((s) => s && !/^\d{4}-\d{2}$/.test(s));
    expect(expected.length).toBeGreaterThan(30);
    for (const s of expected) expect(text).toContain(s.replace(/\s+/g, ' ').toLowerCase());
  });

  it('keeps order, headings, dates and design intent', () => {
    const { doc } = migrate(legacy);
    expect(doc.version).toBe(SCHEMA_VERSION);
    expect(doc.template).toBe('classic');
    expect(doc.sections.map((s) => s.title).slice(0, 3)).toEqual(['Profile', 'Education', 'Experience']);
    expect(doc.sections.find((s) => s.type === 'experience')!.entries[1]).toMatchObject({
      start: '2024-09',
      current: true,
    });
    expect(doc.design).toMatchObject({ accent: '#2563eb', fontBody: 'Inter', lengthMode: 'strict1' });
  });

  it('keeps skills from version 1 files, which the original lost on import', () => {
    const { doc } = migrate({ v: 1, personal: { name: 'A' }, skills: [{ name: 'Java', level: 'Basic' }] });
    expect(toPlainText(doc)).toContain('Java (Basic)');
  });

  it('keeps both the simple and the detailed form of a section', () => {
    const { doc } = migrate({
      v: 5,
      personal: {},
      mode: { skills: 'simple' },
      simple: { skills: 'Go' },
      skills: [{ name: 'Rust', level: '' }],
    });
    const skills = doc.sections.find((s) => s.type === 'skills')!;
    expect([skills.mode, skills.text, skills.entries[0]!.title]).toEqual(['text', 'Go', 'Rust']);
  });

  it('treats formatting characters in old text as literal', () => {
    const { doc } = migrate({ v: 5, personal: { summary: 'Rated 5* by [clients] in __init__' } });
    expect(toPlainText(doc)).toContain('Rated 5* by [clients] in __init__');
  });
});

describe('untrusted input', () => {
  it.each([null, 3, 'x', [], {}, { foo: 1 }])('rejects %j', (v) => {
    expect(() => migrate(v)).toThrow(ImportError);
  });

  it('drops a photograph that is not an image data URL and says so', () => {
    for (const src of [
      'x" onerror="alert(1)',
      'https://example.com/a.png',
      'data:image/svg+xml;base64,PHN2Zz4=',
      'data:text/html;base64,AAAA',
    ]) {
      for (const file of [
        { v: 5, personal: {}, design: { photo: src } },
        { app: 'resume-studio', version: 10, photo: { src } },
      ]) {
        const { doc, warnings } = migrate(file);
        expect(doc.photo).toBeNull();
        expect(warnings.join()).toMatch(/photograph/);
      }
    }
  });

  it('survives wrong types everywhere', () => {
    const { doc } = migrate({
      app: 'resume-studio',
      version: 10,
      personal: [],
      sections: [null, 5, { type: 'experience', entries: [{ title: {}, start: [], fields: 'x', hidden: [1, 'url'] }] }],
      design: { fontSize: 'huge', accent: 'red;}', marginTop: 9999 },
    });
    expect(doc.sections).toHaveLength(1);
    expect(doc.sections[0]!.entries[0]).toMatchObject({ title: '', start: '', hidden: ['url'] });
    expect(doc.design).toEqual({ marginTop: 50 });
  });

  it('reports and keeps what it does not understand', () => {
    const { doc, warnings } = migrate({
      app: 'resume-studio',
      version: 99,
      sections: [{ type: 'hologram', title: 'Holo', text: 'kept', mode: 'text' }],
      design: { sparkle: 1 },
      future: { a: 1 },
    });
    expect(doc.sections[0]).toMatchObject({ type: 'custom', title: 'Holo', text: 'kept' });
    expect(doc.unsupported).toEqual({ future: { a: 1 } });
    expect(warnings.join(' ')).toMatch(/newer version.*unknown type.*sparkle.*future/);
  });

  it('replaces duplicate ids', () => {
    const s = { id: 'same', type: 'custom', entries: [{ id: 'same' }, { id: 'same' }] };
    const { doc } = migrate({ app: 'resume-studio', version: 10, sections: [s, s] });
    const ids = doc.sections.flatMap((x) => [x.id, ...x.entries.map((e) => e.id)]);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

it('round-trips a current document without change', () => {
  const doc = sampleDoc({ design: { fontSize: 11 }, folder: 'F', targetRole: 'R' });
  const { doc: again, warnings } = migrate(JSON.parse(JSON.stringify(doc)));
  expect(again).toEqual(doc);
  expect(warnings).toEqual([]);
});
