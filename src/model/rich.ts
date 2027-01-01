/**
 * Controlled rich text.
 *
 * Text is stored as a small Markdown-like string, so stored documents never contain HTML:
 *   **bold**  *italic*  __underline__  [label](https://example.com)
 *   "- " starts a bullet, "1. " a numbered item. A backslash escapes a marker.
 */

export interface Run {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  href?: string;
}

export interface Line {
  kind: 'p' | 'ul' | 'ol';
  /** Number shown for `ol` items. */
  n?: number;
  /** True when a blank line precedes this one. */
  gap: boolean;
  runs: Run[];
}

const SAFE_SCHEME = /^(https?|mailto|tel):/i;
const ANY_SCHEME = /^[a-z][a-z0-9+.-]*:/i;
const DOMAIN = /^(?:[\p{L}\p{N}](?:[\p{L}\p{N}-]*[\p{L}\p{N}])?\.)+\p{L}{2,}(?::\d+)?(?:[/?#]\S*)?$/u;
const EMAIL = /^[^\s@/:]+@[^\s@]+\.[^\s@]+$/;

/** Returns a link target for http(s), mailto and tel addresses only; null for anything else. */
export function safeUrl(input: string): string | null {
  // Browsers ignore control characters inside schemes, so remove them before checking.
  // eslint-disable-next-line no-control-regex
  const s = input.replace(/[\u0000-\u0020\u007f]/g, '');
  if (!s) return null;
  if (EMAIL.test(s)) return `mailto:${s}`;
  const candidate = ANY_SCHEME.test(s) && !DOMAIN.test(s) ? s : `https://${s}`;
  if (!SAFE_SCHEME.test(candidate)) return null;
  if (!/^https?:/i.test(candidate)) return candidate;
  try {
    const url = new URL(candidate);
    return url.hostname.includes('.') || url.hostname === 'localhost' ? url.href : null;
  } catch {
    return null;
  }
}

export const escapeRich = (s: string) => s.replace(/([\\*_[\]])/g, '\\$1').replace(/^(\s*)(-|\d+\.)(\s)/gm, '$1\\$2$3');

function parseInline(src: string): Run[] {
  const runs: Run[] = [];
  const style = { bold: false, italic: false, underline: false };
  let buf = '';
  const flush = (href?: string, text = buf) => {
    if (text) {
      runs.push({
        text,
        ...(style.bold && { bold: true }),
        ...(style.italic && { italic: true }),
        ...(style.underline && { underline: true }),
        ...(href && { href }),
      });
    }
    buf = '';
  };
  // A marker only opens when its partner exists further on, so stray asterisks stay literal.
  const toggle = (key: keyof typeof style, marker: string, at: number) => {
    if (!style[key] && findMarker(src, marker, at + marker.length) < 0) return false;
    flush();
    style[key] = !style[key];
    return true;
  };
  for (let i = 0; i < src.length;) {
    const c = src[i]!;
    if (c === '\\' && i + 1 < src.length) {
      buf += src[i + 1];
      i += 2;
    } else if (src.startsWith('**', i) && toggle('bold', '**', i)) i += 2;
    else if (src.startsWith('__', i) && toggle('underline', '__', i)) i += 2;
    else if (c === '*' && !src.startsWith('**', i) && toggle('italic', '*', i)) i += 1;
    else if (c === '[') {
      const m = /^\[((?:\\.|[^\]\\])+)\]\(([^)\s]+)\)/.exec(src.slice(i));
      const href = m && safeUrl(m[2]!);
      if (m) {
        flush();
        flush(href || undefined, m[1]!.replace(/\\(.)/g, '$1'));
        i += m[0].length;
      } else {
        buf += c;
        i += 1;
      }
    } else {
      buf += c;
      i += 1;
    }
  }
  flush();
  return runs;
}

function findMarker(src: string, marker: string, from: number): number {
  for (let i = from; i < src.length; i++) {
    if (src[i] === '\\') i++;
    else if (marker === '*' && src.startsWith('**', i)) i++;
    else if (src.startsWith(marker, i)) return i;
  }
  return -1;
}

export function parseRich(src: string): Line[] {
  const out: Line[] = [];
  let gap = false;
  let n = 0;
  for (const raw of src.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) {
      gap = out.length > 0;
      continue;
    }
    const bullet = /^[-•]\s+(.*)$/.exec(line);
    const numbered = /^\d+\.\s+(.*)$/.exec(line);
    n = numbered ? n + 1 : 0;
    const runs = parseInline(bullet?.[1] ?? numbered?.[1] ?? line);
    if (runs.length) out.push({ kind: bullet ? 'ul' : numbered ? 'ol' : 'p', ...(numbered && { n }), gap, runs });
    gap = false;
  }
  return out;
}

export const runsText = (runs: Run[]) => runs.map((r) => r.text).join('');

/** Plain text, one line per paragraph or list item, without markers. */
export const richText = (src: string) =>
  parseRich(src)
    .map((l) => runsText(l.runs))
    .join('\n');

export function serializeRuns(runs: Run[]): string {
  return runs
    .map((r) => {
      // Markers must hug the text, so surrounding spaces move outside them.
      const [, lead, core, trail] = /^(\s*)([\s\S]*?)(\s*)$/.exec(r.text)!;
      if (!core) return r.text;
      let s = escapeRich(core);
      if (r.href) s = `[${s}](${r.href.replace(/[()\s]/g, encodeURIComponent)})`;
      if (r.underline) s = `__${s}__`;
      if (r.italic) s = `*${s}*`;
      if (r.bold) s = `**${s}**`;
      return lead! + s + trail!;
    })
    .join('');
}
