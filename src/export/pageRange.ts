/** Reads "1-2, 4". Returns undefined for all pages and null when the text is not a valid range. */
export function parsePageRange(text: string, total: number): number[] | undefined | null {
  if (!text.trim()) return undefined;
  const pages = new Set<number>();
  for (const part of text.split(',')) {
    const m = /^\s*(\d+)\s*(?:[-–]\s*(\d+)\s*)?$/.exec(part);
    if (!m) return null;
    const from = Number(m[1]);
    const to = Number(m[2] ?? m[1]);
    if (from < 1 || to < from || to > total) return null;
    for (let p = from; p <= to; p++) pages.add(p);
  }
  return [...pages].sort((a, b) => a - b);
}
