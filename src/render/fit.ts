/** Page-length fitting: tightens spacing before type and never goes below readable limits. */
import { PROPS, type Design, type DesignKey } from '../model/design';

export interface FitLimits {
  pages: number;
  fontSize: number;
  lineHeight: number;
  margin: number;
}

const LIMITS: Record<Exclude<Design['lengthMode'], 'auto'>, FitLimits> = {
  prefer1: { pages: 1, fontSize: 9.5, lineHeight: 1.25, margin: 12 },
  strict1: { pages: 1, fontSize: 9, lineHeight: 1.18, margin: 9 },
  prefer2: { pages: 2, fontSize: 9.5, lineHeight: 1.25, margin: 12 },
};

export const fitLimits = (d: Design): FitLimits | null => (d.lengthMode === 'auto' ? null : LIMITS[d.lengthMode]);

/** Interpolation steps; a whole number keeps repeated runs stable while typing. */
export const FIT_STEPS = 32;

/** Progress of one stage while overall progress moves from `from` to `to`. */
const stage = (k: number, from: number, to: number) => Math.min(1, Math.max(0, (k - from) / (to - from)));

/** `k` runs from 0 (unchanged) to 1 (tightest). Values already below a limit are left alone. */
export function compress(d: Design, k: number, limits: FitLimits): Design {
  if (k <= 0) return d;
  const toward = (value: number, floor: number, t: number) => (value <= floor ? value : value + (floor - value) * t);
  const gaps = stage(k, 0, 0.35);
  const margins = stage(k, 0.2, 0.5);
  const leading = stage(k, 0.35, 0.7);
  const type = stage(k, 0.6, 1);
  const fontSize = toward(d.fontSize, limits.fontSize, type);
  const scale = fontSize / d.fontSize;
  return {
    ...d,
    sectionGap: toward(d.sectionGap, 6, gaps),
    entryGap: toward(d.entryGap, 3.5, gaps),
    bulletGap: toward(d.bulletGap, 0, gaps),
    headerGap: toward(d.headerGap, 5, gaps),
    marginTop: toward(d.marginTop, limits.margin, margins),
    marginBottom: toward(d.marginBottom, limits.margin, margins),
    marginLeft: toward(d.marginLeft, limits.margin, margins),
    marginRight: toward(d.marginRight, limits.margin, margins),
    lineHeight: toward(d.lineHeight, limits.lineHeight, leading),
    fontSize,
    nameSize: d.nameSize * scale,
    headlineSize: d.headlineSize * scale,
    headingSize: d.headingSize * scale,
  };
}

const REPORTED: DesignKey[] = [
  'sectionGap',
  'entryGap',
  'marginTop',
  'marginBottom',
  'marginLeft',
  'marginRight',
  'lineHeight',
  'fontSize',
];

/** Readable list of what fitting changed. */
export function describeFit(before: Design, after: Design): string[] {
  return REPORTED.flatMap((key) => {
    const p = PROPS[key];
    const [a, b] = [before[key] as number, after[key] as number];
    if (Math.abs(a - b) < 0.01) return [];
    const show = (n: number) => String(Math.round(n * 100) / 100);
    const unit = p.type === 'number' && p.unit ? ` ${p.unit}` : '';
    return [`${p.label}: ${show(a)} → ${show(b)}${unit}`];
  });
}
