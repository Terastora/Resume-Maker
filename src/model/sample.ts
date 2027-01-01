/** Fictional content for template previews, the example document and tests. */
import { newDoc, newEntry, newSection } from './create';
import type { ResumeDoc } from './types';

export function sampleDoc(init: Partial<ResumeDoc> = {}): ResumeDoc {
  return newDoc({
    name: 'Example resume',
    template: 'minimal',
    personal: {
      name: 'Maren Okafor',
      headline: 'Software engineer, data products',
      email: 'maren.okafor@example.com',
      phone: '+44 20 7946 0102',
      location: 'Leeds, United Kingdom',
      website: 'marenokafor.example',
      linkedin: 'linkedin.com/in/marenokafor-example',
      github: 'github.com/marenokafor-example',
      extra: [],
    },
    sections: [
      newSection('summary', {
        title: 'Summary',
        text: 'Software engineer with six years of experience building reporting and scheduling tools for logistics teams. Works across TypeScript, Python and PostgreSQL, and enjoys turning unclear operational problems into small, dependable systems.',
      }),
      newSection('experience', {
        entries: [
          newEntry({
            title: 'Senior Software Engineer',
            subtitle: 'Halden Freight Systems',
            location: 'Leeds',
            start: '2022-03',
            current: true,
            body: '- Led the rebuild of the dispatch planner used by **140 depots**, replacing nightly batch files with live updates.\n- Cut the median planning run from 11 minutes to 50 seconds by moving route scoring into PostgreSQL.\n- Mentored three engineers and introduced weekly design reviews.',
          }),
          newEntry({
            title: 'Software Engineer',
            subtitle: 'Northgate Analytics',
            location: 'Manchester',
            start: '2019-09',
            end: '2022-02',
            body: '- Built the customer reporting portal in React and FastAPI, now the main source of monthly figures for 60 clients.\n- Raised automated test coverage of the billing service from 35% to 82%.\n- Wrote the incident guide still used by the on-call rota.',
          }),
        ],
      }),
      newSection('projects', {
        entries: [
          newEntry({
            title: 'Tidetable',
            subtitle: 'TypeScript, SQLite',
            url: 'github.com/marenokafor-example/tidetable',
            body: '- Offline tide and daylight planner for coastal walkers, with forecasts for 220 locations.',
          }),
        ],
      }),
      newSection('education', {
        entries: [
          newEntry({
            title: 'BSc Computer Science',
            subtitle: 'University of York',
            location: 'York',
            start: '2016-09',
            end: '2019-06',
            body: 'First-class honours. Dissertation on incremental query planning.',
          }),
        ],
      }),
      newSection('skills', {
        text: 'Languages: TypeScript, Python, SQL, Go\nFrameworks: React, FastAPI, Node.js\nInfrastructure: PostgreSQL, Docker, Terraform, AWS',
      }),
      newSection('certifications', {
        mode: 'text',
        text: 'AWS Certified Developer, 2024\nProfessional Scrum Master I, 2021',
        style: { listStyle: 'lines' },
      }),
      newSection('languages', { text: 'English (native)\nNorwegian (professional)' }),
    ],
    ...init,
  });
}
