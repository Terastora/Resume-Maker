import { BASE_DESIGN, type Design } from '../model/design';
import type { SectionType } from '../model/sections';
import type { ResumeDoc } from '../model/types';

export interface Template {
  id: string;
  name: string;
  description: string;
  category: 'Professional' | 'Academic' | 'Technical' | 'Expressive' | 'Original';
  /** Single column, conventional reading order, no decoration that hinders text extraction. */
  machineReadable: boolean;
  /** Position in the gallery. */
  order: number;
  design: Partial<Design>;
  /** Sections placed in the side column when the layout has one. */
  sideSections: SectionType[];
}

/** Every file in definitions/ is a template; adding one needs no other change. */
const modules = import.meta.glob<{ default: Template }>('./definitions/*.ts', { eager: true });

export const TEMPLATES: Template[] = Object.values(modules)
  .map((m) => m.default)
  .sort((a, b) => a.order - b.order);

export const DEFAULT_TEMPLATE = 'minimal';

export const templateById = (id: string): Template =>
  TEMPLATES.find((t) => t.id === id) ?? TEMPLATES.find((t) => t.id === DEFAULT_TEMPLATE)!;

/** Base values, then the template, then the document's own overrides. */
export const resolveDesign = (doc: Pick<ResumeDoc, 'template' | 'design'>): Design => ({
  ...BASE_DESIGN,
  ...templateById(doc.template).design,
  ...doc.design,
});
