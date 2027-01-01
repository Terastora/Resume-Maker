import { newDoc, newEntry, newSection } from '../../src/model/create';
import type { ResumeDoc } from '../../src/model/types';

/** A fictional long resume with irregular content: long names, long bullets and many entries. */
export function longDoc({ positions = 14 } = {}): ResumeDoc {
  const bullets = (n: number) =>
    Array.from({ length: 2 + (n % 3) }, (_, i) =>
      i === 1
        ? `- Coordinated delivery across ${n + 2} regional offices, including contract renewals, supplier audits and the migration of records that had been kept on paper since the archive was founded`
        : `- Reduced handling time in area ${n}.${i} by ${10 + n} percent`,
    ).join('\n');
  return newDoc({
    name: 'Long sample',
    personal: {
      name: 'Aleksandra Wilhelmina van der Steen-Konstantinopoulou',
      headline: 'Operations manager',
      email: 'aleksandra@example.org',
      phone: '+31 20 555 0199',
      location: 'Prins Hendrikkade 120, 1011 AM Amsterdam, Netherlands',
      website: 'example.org/a-rather-long-portfolio-address',
      linkedin: '',
      github: '',
      extra: [],
    },
    sections: [
      newSection('summary', { text: 'Operations manager with experience in public archives and freight.' }),
      newSection('experience', {
        entries: Array.from({ length: positions }, (_, i) =>
          newEntry({
            title: `Position ${i + 1}`,
            subtitle: 'Koninklijke Nederlandse Maatschappij voor Scheepvaart en Internationale Logistiek',
            location: 'Rotterdam',
            start: `${2022 - i}-03`,
            end: `${2023 - i}-02`,
            body: bullets(i + 1),
          }),
        ),
      }),
      newSection('education', {
        entries: [newEntry({ title: 'MSc Logistics', subtitle: 'Erasmus University', end: '2008' })],
      }),
      newSection('skills', { text: 'Planning, Negotiation, Auditing, Dutch, Greek, English' }),
    ],
  });
}
