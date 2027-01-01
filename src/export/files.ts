import type { ResumeDoc } from '../model/types';

export function download(content: Blob | string, filename: string, type = 'text/plain;charset=utf-8'): void {
  const url = URL.createObjectURL(typeof content === 'string' ? new Blob([content], { type }) : content);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  // Some browsers start reading the file after the click handler returns.
  setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

/** Removes characters that file systems reject while keeping letters of every script. */
export const safeFilename = (name: string): string =>
  name
    // eslint-disable-next-line no-control-regex
    .replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/^[. ]+|[. ]+$/g, '')
    .slice(0, 120) || 'resume';

export const defaultFilename = (doc: ResumeDoc): string =>
  safeFilename(doc.personal.name ? `${doc.personal.name} - ${doc.targetRole || 'Resume'}` : doc.name);
