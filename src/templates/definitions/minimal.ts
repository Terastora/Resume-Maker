import type { Template } from '..';

export default {
  id: 'minimal',
  name: 'Minimal Professional',
  description: 'Conservative single column with a restrained hierarchy. Suits most applications.',
  category: 'Professional',
  machineReadable: true,
  order: 1,
  sideSections: [],
  design: {
    fontBody: 'Source Sans 3',
    fontSize: 10.5,
    accent: '#1E2421',
    nameSize: 23,
    nameWeight: '600',
    contactSeparator: '|',
    headerGap: 12,
    headingSize: 10,
    headingCase: 'uppercase',
    headingSpacing: 0.9,
    headingColor: 'text',
    divider: 'below',
    dividerWidth: 0.5,
    titleWeight: '600',
  },
} satisfies Template;
