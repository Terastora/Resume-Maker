/**
 * Registry of every customisable design property.
 *
 * The registry drives the inspector, import validation, inheritance and CSS custom properties, so a
 * new property is added here and then used in document.css or the renderer.
 */

export const FONTS: Record<string, string> = {
  'Source Sans 3': 'sans-serif',
  'IBM Plex Sans': 'sans-serif',
  Inter: 'sans-serif',
  'Source Serif 4': 'serif',
  Lora: 'serif',
  Merriweather: 'serif',
  'IBM Plex Mono': 'monospace',
};

export interface Design {
  paper: 'a4' | 'letter' | 'legal' | 'custom';
  orientation: 'portrait' | 'landscape';
  paperWidth: number;
  paperHeight: number;
  marginTop: number;
  marginBottom: number;
  marginLeft: number;
  marginRight: number;
  lengthMode: 'auto' | 'prefer1' | 'strict1' | 'prefer2';
  layout: 'single' | 'side-left' | 'side-right' | 'two-equal';
  sideWidth: number;
  columnGap: number;
  headingPlacement: 'top' | 'side';
  gutter: number;
  fontBody: string;
  fontHeading: string;
  fontSize: number;
  fontWeight: '400' | '600';
  lineHeight: number;
  letterSpacing: number;
  textAlign: 'start' | 'justify';
  direction: 'ltr' | 'rtl';
  textColor: string;
  mutedColor: string;
  accent: string;
  pageColor: string;
  sideColor: string;
  sideTextColor: string;
  headerStyle: 'plain' | 'band' | 'split' | 'sidebar' | 'main';
  headerAlign: 'start' | 'center' | 'end';
  nameFont: string;
  nameSize: number;
  nameWeight: '400' | '600' | '700';
  nameCase: 'none' | 'uppercase';
  nameSpacing: number;
  nameColor: 'text' | 'accent';
  headlineSize: number;
  headlineCase: 'none' | 'uppercase';
  contactLayout: 'inline' | 'stacked';
  contactSeparator: string;
  headerColor: string;
  headerTextColor: string;
  headerRule: 'none' | 'thin' | 'thick' | 'double';
  headerGap: number;
  photoShow: boolean;
  photoSize: number;
  photoShape: 'square' | 'rounded' | 'circle';
  photoPosition: 'start' | 'end';
  sectionGap: number;
  headingFont: string;
  headingSize: number;
  headingWeight: '400' | '600' | '700';
  headingAlign: 'start' | 'center' | 'end';
  headingCase: 'none' | 'uppercase';
  headingSpacing: number;
  headingColor: 'text' | 'accent' | 'muted';
  divider: 'none' | 'below' | 'above' | 'bar';
  dividerStyle: 'solid' | 'dashed' | 'dotted';
  dividerWidth: number;
  dividerColor: 'text' | 'accent' | 'light';
  listStyle: 'inline' | 'bullets' | 'columns' | 'chips' | 'lines' | 'bars';
  entryGap: number;
  entryLayout: 'stacked' | 'org-first' | 'inline';
  datePlacement: 'right' | 'left' | 'below' | 'inline';
  dateFormat: string;
  presentLabel: string;
  expectedLabel: string;
  titleWeight: '400' | '600' | '700';
  subtitleStyle: 'italic' | 'normal' | 'accent';
  bullet: 'disc' | 'dash' | 'square' | 'none';
  bulletIndent: number;
  bulletGap: number;
  pageNumbers: 'none' | 'start' | 'center' | 'end';
  footerText: string;
  runningHeader: boolean;
}

export type DesignKey = keyof Design;
type Scope = 'section' | 'entry';

interface PropBase {
  label: string;
  group: PropGroup;
  /** Hidden behind "Advanced" in the inspector. */
  advanced?: boolean;
  /** Levels at which the property can be overridden below the document. */
  scope?: Scope[];
  /** Only shown when this returns true. */
  when?: (d: Design) => boolean;
  help?: string;
}
export type Prop = PropBase &
  (
    | { type: 'number'; min: number; max: number; step: number; unit: string; default: number }
    | { type: 'select'; options: [value: string, label: string][]; default: string }
    | { type: 'color'; default: string }
    | { type: 'text'; max: number; default: string }
    | { type: 'toggle'; default: boolean }
  );

export const PROP_GROUPS = [
  'Page',
  'Layout',
  'Typography',
  'Colors',
  'Header',
  'Photograph',
  'Section headings',
  'Entries',
  'Footer',
] as const;
export type PropGroup = (typeof PROP_GROUPS)[number];

const S: Scope[] = ['section'];
const SE: Scope[] = ['section', 'entry'];
const fontOptions = Object.keys(FONTS).map((f) => [f, f] as [string, string]);
const inheritFont = (label: string): [string, string][] => [['', label], ...fontOptions];
const align: [string, string][] = [
  ['start', 'Left'],
  ['center', 'Center'],
  ['end', 'Right'],
];
const weights: [string, string][] = [
  ['400', 'Regular'],
  ['600', 'Semibold'],
  ['700', 'Bold'],
];
const caseOptions: [string, string][] = [
  ['none', 'As typed'],
  ['uppercase', 'Uppercase'],
];
const hasSide = (d: Design) => d.layout === 'side-left' || d.layout === 'side-right';
const margin = (label: string): Prop => ({
  label,
  group: 'Page',
  type: 'number',
  min: 5,
  max: 50,
  step: 0.5,
  unit: 'mm',
  default: 18,
});
const num = (
  group: PropGroup,
  label: string,
  [min, max, step]: [number, number, number],
  unit: string,
  def: number,
  extra: Partial<PropBase> = {},
): Prop => ({ type: 'number', group, label, min, max, step, unit, default: def, ...extra });
const sel = (
  group: PropGroup,
  label: string,
  options: [string, string][],
  def: string,
  extra: Partial<PropBase> = {},
): Prop => ({ type: 'select', group, label, options, default: def, ...extra });
const color = (group: PropGroup, label: string, def: string, extra: Partial<PropBase> = {}): Prop => ({
  type: 'color',
  group,
  label,
  default: def,
  ...extra,
});

export const PROPS: Record<DesignKey, Prop> = {
  paper: sel(
    'Page',
    'Paper size',
    [
      ['a4', 'A4 (210 × 297 mm)'],
      ['letter', 'US Letter (8.5 × 11 in)'],
      ['legal', 'US Legal (8.5 × 14 in)'],
      ['custom', 'Custom'],
    ],
    'a4',
  ),
  orientation: sel(
    'Page',
    'Orientation',
    [
      ['portrait', 'Portrait'],
      ['landscape', 'Landscape'],
    ],
    'portrait',
    { advanced: true },
  ),
  paperWidth: num('Page', 'Paper width', [90, 420, 1], 'mm', 210, { when: (d) => d.paper === 'custom' }),
  paperHeight: num('Page', 'Paper height', [120, 600, 1], 'mm', 297, { when: (d) => d.paper === 'custom' }),
  lengthMode: sel(
    'Page',
    'Document length',
    [
      ['auto', 'As long as needed'],
      ['prefer1', 'Prefer one page'],
      ['strict1', 'One page, tighter limits'],
      ['prefer2', 'Prefer two pages'],
    ],
    'auto',
    { help: 'Spacing is tightened first, type last. Your own settings are not changed.' },
  ),
  marginTop: margin('Top margin'),
  marginBottom: margin('Bottom margin'),
  marginLeft: margin('Left margin'),
  marginRight: margin('Right margin'),

  layout: sel(
    'Layout',
    'Columns',
    [
      ['single', 'Single column'],
      ['side-left', 'Side column, left'],
      ['side-right', 'Side column, right'],
      ['two-equal', 'Two equal columns'],
    ],
    'single',
  ),
  sideWidth: num('Layout', 'Side column width', [20, 45, 1], '%', 32, { when: hasSide }),
  columnGap: num('Layout', 'Column spacing', [2, 20, 0.5], 'mm', 8, { when: (d) => d.layout !== 'single' }),
  headingPlacement: sel(
    'Layout',
    'Heading position',
    [
      ['top', 'Above content'],
      ['side', 'In the margin'],
    ],
    'top',
    { when: (d) => d.layout === 'single' },
  ),
  gutter: num('Layout', 'Heading and date gutter', [18, 60, 1], 'mm', 34, {
    when: (d) => d.headingPlacement === 'side' || d.datePlacement === 'left',
  }),

  fontBody: sel('Typography', 'Body font', fontOptions, 'Source Sans 3', { scope: S }),
  fontHeading: sel('Typography', 'Display font', inheritFont('Same as body'), ''),
  fontSize: num('Typography', 'Text size', [7.5, 16, 0.1], 'pt', 10.5, { scope: SE }),
  lineHeight: num('Typography', 'Line height', [1, 2, 0.01], '', 1.4, { scope: SE }),
  fontWeight: sel('Typography', 'Text weight', weights.slice(0, 2), '400', { advanced: true, scope: S }),
  letterSpacing: num('Typography', 'Letter spacing', [-0.3, 1.5, 0.05], 'pt', 0, { advanced: true, scope: S }),
  textAlign: sel(
    'Typography',
    'Text alignment',
    [
      ['start', 'Natural'],
      ['justify', 'Justified'],
    ],
    'start',
    { scope: SE },
  ),
  direction: sel(
    'Typography',
    'Text direction',
    [
      ['ltr', 'Left to right'],
      ['rtl', 'Right to left'],
    ],
    'ltr',
    { advanced: true },
  ),

  accent: color('Colors', 'Accent', '#285C49', { scope: S }),
  textColor: color('Colors', 'Text', '#1E2421', { scope: SE }),
  mutedColor: color('Colors', 'Secondary text', '#56605A', { scope: SE }),
  pageColor: color('Colors', 'Page background', '#FFFFFF', { advanced: true }),
  sideColor: color('Colors', 'Side column background', '#FFFFFF', { when: hasSide }),
  sideTextColor: color('Colors', 'Side column text', '#1E2421', { when: hasSide }),

  headerStyle: sel(
    'Header',
    'Arrangement',
    [
      ['plain', 'Stacked'],
      ['split', 'Name and contact side by side'],
      ['band', 'Colored band'],
      ['sidebar', 'Inside side column'],
      ['main', 'Name in main column, contact in side'],
    ],
    'plain',
  ),
  headerAlign: sel('Header', 'Name alignment', align, 'start'),
  nameFont: sel('Header', 'Name font', inheritFont('Same as display font'), '', { advanced: true }),
  nameSize: num('Header', 'Name size', [12, 48, 0.5], 'pt', 24),
  nameWeight: sel('Header', 'Name weight', weights, '700'),
  nameCase: sel('Header', 'Name capitalization', caseOptions, 'none', { advanced: true }),
  nameSpacing: num('Header', 'Name letter spacing', [-1, 6, 0.1], 'pt', 0, { advanced: true }),
  nameColor: sel(
    'Header',
    'Name color',
    [
      ['text', 'Text'],
      ['accent', 'Accent'],
    ],
    'text',
  ),
  headlineSize: num('Header', 'Headline size', [8, 20, 0.5], 'pt', 11.5),
  headlineCase: sel('Header', 'Headline capitalization', caseOptions, 'none', { advanced: true }),
  contactLayout: sel(
    'Header',
    'Contact details',
    [
      ['inline', 'On one line'],
      ['stacked', 'One per line'],
    ],
    'inline',
  ),
  contactSeparator: sel(
    'Header',
    'Contact separator',
    [
      ['•', 'Bullet •'],
      ['·', 'Dot ·'],
      ['|', 'Bar |'],
      ['–', 'Dash –'],
      ['', 'Space'],
    ],
    '•',
    { when: (d) => d.contactLayout === 'inline' },
  ),
  headerColor: color('Header', 'Band background', '#285C49', { when: (d) => d.headerStyle === 'band' }),
  headerTextColor: color('Header', 'Band text', '#FFFFFF', { when: (d) => d.headerStyle === 'band' }),
  headerRule: sel(
    'Header',
    'Line below header',
    [
      ['none', 'None'],
      ['thin', 'Thin'],
      ['thick', 'Thick'],
      ['double', 'Double'],
    ],
    'none',
  ),
  headerGap: num('Header', 'Space below header', [0, 48, 1], 'pt', 14),

  photoShow: {
    type: 'toggle',
    group: 'Photograph',
    label: 'Show photograph',
    default: false,
  },
  photoSize: num('Photograph', 'Size', [15, 70, 1], 'mm', 30),
  photoShape: sel(
    'Photograph',
    'Shape',
    [
      ['square', 'Square'],
      ['rounded', 'Rounded'],
      ['circle', 'Circle'],
    ],
    'rounded',
  ),
  photoPosition: sel(
    'Photograph',
    'Position',
    [
      ['start', 'Before name'],
      ['end', 'After name'],
    ],
    'start',
  ),

  sectionGap: num('Section headings', 'Space before section', [0, 40, 0.5], 'pt', 13, { scope: S }),
  headingFont: sel('Section headings', 'Font', inheritFont('Same as display font'), '', {
    advanced: true,
    scope: S,
  }),
  headingSize: num('Section headings', 'Size', [7, 24, 0.5], 'pt', 11, { scope: S }),
  headingWeight: sel('Section headings', 'Weight', weights, '700', { scope: S }),
  headingAlign: sel('Section headings', 'Alignment', align, 'start', { scope: S }),
  headingCase: sel('Section headings', 'Capitalization', caseOptions, 'none', { scope: S }),
  headingSpacing: num('Section headings', 'Letter spacing', [-0.5, 5, 0.1], 'pt', 0, { advanced: true, scope: S }),
  headingColor: sel(
    'Section headings',
    'Color',
    [
      ['accent', 'Accent'],
      ['text', 'Text'],
      ['muted', 'Secondary text'],
    ],
    'accent',
    { scope: S },
  ),
  divider: sel(
    'Section headings',
    'Divider',
    [
      ['none', 'None'],
      ['below', 'Below heading'],
      ['above', 'Above heading'],
      ['bar', 'Bar beside heading'],
    ],
    'below',
    { scope: S },
  ),
  dividerStyle: sel(
    'Section headings',
    'Divider style',
    [
      ['solid', 'Solid'],
      ['dashed', 'Dashed'],
      ['dotted', 'Dotted'],
    ],
    'solid',
    { advanced: true, scope: S, when: (d) => d.divider !== 'none' },
  ),
  dividerWidth: num('Section headings', 'Divider thickness', [0.25, 5, 0.25], 'pt', 0.75, {
    scope: S,
    when: (d) => d.divider !== 'none',
  }),
  dividerColor: sel(
    'Section headings',
    'Divider color',
    [
      ['light', 'Light gray'],
      ['text', 'Text'],
      ['accent', 'Accent'],
    ],
    'light',
    { scope: S, when: (d) => d.divider !== 'none' },
  ),

  entryGap: num('Entries', 'Space between entries', [0, 30, 0.5], 'pt', 8, { scope: SE }),
  entryLayout: sel(
    'Entries',
    'Title arrangement',
    [
      ['stacked', 'Title, then organization'],
      ['org-first', 'Organization, then title'],
      ['inline', 'All on one line'],
    ],
    'stacked',
    { scope: SE },
  ),
  datePlacement: sel(
    'Entries',
    'Date position',
    [
      ['right', 'Right edge'],
      ['left', 'Left gutter'],
      ['below', 'Below title'],
      ['inline', 'After title'],
    ],
    'right',
    { scope: SE },
  ),
  dateFormat: sel(
    'Entries',
    'Date format',
    [
      ['MMM YYYY', 'May 2026'],
      ['MMMM YYYY', 'May 2026 (full month)'],
      ['MM/YYYY', '05/2026'],
      ['MM.YYYY', '05.2026'],
      ['YYYY-MM', '2026-05'],
      ['YYYY', '2026'],
      ['D MMM YYYY', '12 May 2026'],
      ['MMM D, YYYY', 'May 12, 2026'],
      ['locale', 'Match document language'],
    ],
    'MMM YYYY',
    { scope: SE },
  ),
  listStyle: sel(
    'Entries',
    'List style',
    [
      ['inline', 'Running text'],
      ['bullets', 'Bulleted'],
      ['columns', 'Bulleted, two columns'],
      ['lines', 'One per line'],
      ['chips', 'Tags'],
      ['bars', 'Level bars'],
    ],
    'inline',
    { scope: S, help: 'Applies to skills, languages and other short lists.' },
  ),
  titleWeight: sel('Entries', 'Title weight', weights, '700', { scope: SE }),
  subtitleStyle: sel(
    'Entries',
    'Organization style',
    [
      ['normal', 'Regular'],
      ['italic', 'Italic'],
      ['accent', 'Accent color'],
    ],
    'normal',
    { scope: SE },
  ),
  bullet: sel(
    'Entries',
    'Bullet',
    [
      ['disc', 'Round •'],
      ['dash', 'Dash –'],
      ['square', 'Square ▪'],
      ['none', 'None'],
    ],
    'disc',
    { scope: SE },
  ),
  bulletIndent: num('Entries', 'Bullet indent', [4, 30, 0.5], 'pt', 11, { advanced: true, scope: SE }),
  bulletGap: num('Entries', 'Space between bullets', [0, 10, 0.25], 'pt', 1.5, { advanced: true, scope: SE }),
  presentLabel: {
    type: 'text',
    group: 'Entries',
    label: 'Wording for ongoing',
    max: 24,
    default: 'Present',
    advanced: true,
  },
  expectedLabel: {
    type: 'text',
    group: 'Entries',
    label: 'Wording for expected dates',
    max: 24,
    default: 'Expected',
    advanced: true,
  },

  pageNumbers: sel('Footer', 'Page numbers', [['none', 'None'], ...align], 'none'),
  footerText: { type: 'text', group: 'Footer', label: 'Footer text', max: 120, default: '' },
  runningHeader: {
    type: 'toggle',
    group: 'Footer',
    label: 'Repeat name on later pages',
    default: false,
  },
};

export const DESIGN_KEYS = Object.keys(PROPS) as DesignKey[];

export const BASE_DESIGN = Object.fromEntries(DESIGN_KEYS.map((k) => [k, PROPS[k].default])) as unknown as Design;

const HEX = /^#[0-9a-f]{6}$/i;

/** Returns the value coerced into the property's allowed range, or undefined when it is unusable. */
export function validateProp(key: DesignKey, value: unknown): Design[DesignKey] | undefined {
  const p = PROPS[key];
  switch (p.type) {
    case 'number': {
      const n = typeof value === 'string' && value.trim() ? Number(value) : value;
      return typeof n === 'number' && Number.isFinite(n) ? Math.min(p.max, Math.max(p.min, n)) : undefined;
    }
    case 'select':
      return p.options.some(([v]) => v === value) ? (value as string) : undefined;
    case 'color':
      return typeof value === 'string' && HEX.test(value) ? value : undefined;
    case 'text':
      return typeof value === 'string' ? value.slice(0, p.max) : undefined;
    case 'toggle':
      return typeof value === 'boolean' ? value : undefined;
  }
}

export function validateDesign(raw: unknown, rejected?: string[]): Partial<Design> {
  const out: Record<string, unknown> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [k, v] of Object.entries(raw)) {
    const ok = Object.hasOwn(PROPS, k) ? validateProp(k as DesignKey, v) : undefined;
    if (ok === undefined) rejected?.push(k);
    else out[k] = ok;
  }
  return out;
}

const PAPER_MM = { a4: [210, 297], letter: [215.9, 279.4], legal: [215.9, 355.6] } as const;

export function paperSize(d: Design): { width: number; height: number } {
  const [w, h] = d.paper === 'custom' ? [d.paperWidth, d.paperHeight] : PAPER_MM[d.paper];
  return d.orientation === 'landscape' ? { width: h, height: w } : { width: w, height: h };
}
