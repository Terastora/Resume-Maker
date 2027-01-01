import { describe, expect, it } from 'vitest';
import { runChecks } from '../../src/analysis/checks';
import { keyTerms, matchJob, stem } from '../../src/analysis/jobMatch';
import { newDoc, newEntry, newSection } from '../../src/model/create';
import { sampleDoc } from '../../src/model/sample';

const ids = (d: Parameters<typeof runChecks>[0]) => runChecks(d).map((f) => f.id.split(':')[0]);

describe('checks', () => {
  it('finds no problems in the example', () => {
    expect(runChecks(sampleDoc()).filter((f) => f.severity !== 'suggestion')).toEqual([]);
  });

  it('reports concrete problems', () => {
    const doc = newDoc({
      sections: [
        newSection('experience', {
          entries: [
            newEntry({
              title: 'Dev',
              subtitle: 'X',
              start: '2024-05',
              end: '2023-01',
              url: 'nope',
              body: '- Responsible for testing in order to ship',
            }),
            newEntry({ title: 'Dev', start: 'Spring' }),
          ],
        }),
        newSection('skills', { text: 'Tools: Git, git' }),
        newSection('awards'),
      ],
      design: { fontSize: 8, textColor: '#cccccc', layout: 'two-equal' },
    });
    expect(ids(doc)).toEqual(
      expect.arrayContaining([
        'name',
        'email',
        'reversed',
        'incomplete',
        'empty',
        'url',
        'skill',
        'size',
        'contrast-text',
        'columns',
        'weak',
        'date',
      ]),
    );
  });

  it('notices repetition across lines', () => {
    const body = [
      '- Managed the weekly release of the billing service',
      '- Managed budgets for two teams',
      '- Managed the weekly release of the billing portal',
    ].join('\n');
    const doc = newDoc({ sections: [newSection('experience', { entries: [newEntry({ title: 'a', body })] })] });
    expect(ids(doc)).toEqual(expect.arrayContaining(['repeat', 'phrase', 'numbers']));
  });

  it('produces unique ids', () => {
    const list = runChecks(sampleDoc({ design: { fontSize: 8, marginLeft: 5 } })).map((f) => f.id);
    expect(new Set(list).size).toBe(list.length);
  });
});

describe('job comparison', () => {
  const text =
    'We need a Python developer with PostgreSQL and Kubernetes. Testing with Kubernetes, C++ and CI/CD pipelines. Python testing is a plus.';
  it('extracts meaningful terms', () => {
    const terms = keyTerms(text).map((t) => t.term.toLowerCase());
    expect(terms).toEqual(expect.arrayContaining(['python', 'postgresql', 'kubernetes', 'c++', 'ci/cd']));
    expect(terms).not.toContain('with');
  });
  it('separates present, missing and profile terms', () => {
    const profile = sampleDoc({
      sections: [newSection('projects', { entries: [newEntry({ title: 'Cluster', body: 'Ran Kubernetes at home' })] })],
    });
    const m = matchJob(text, sampleDoc(), profile);
    expect(m.present.map((t) => t.term)).toEqual(expect.arrayContaining(['Python', 'PostgreSQL']));
    expect(m.missing.map((t) => t.term)).toContain('Kubernetes');
    expect(m.inProfile[0]).toMatchObject({ term: 'Kubernetes', title: 'Cluster' });
  });
  it('matches inflected words', () => {
    for (const [a, b] of [
      ['testing', 'tests'],
      ['managed', 'managing'],
      ['libraries', 'library'],
      ['automation', 'automated'],
    ]) {
      expect(stem(a!), a).toBe(stem(b!));
    }
  });
});
