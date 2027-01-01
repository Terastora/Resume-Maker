/** Opens files chosen by the user. Files are only read; the original is never changed. */
import { copyDoc } from '../model/create';
import { ImportError, migrate } from '../model/migrate';
import type { ResumeDoc, TemplatePreset } from '../model/types';
import { isBackup, readBackup, readPreset } from '../storage/backup';
import { parseResumeText } from './textParser';

const MAX_BYTES = 40 * 1024 * 1024;
/** Upper limit for the unpacked text of a Word file, to refuse decompression bombs. */
const MAX_XML_BYTES = 30 * 1024 * 1024;

export interface Imported {
  docs: ResumeDoc[];
  presets: TemplatePreset[];
  warnings: string[];
  /** True when content was guessed from free text and needs checking. */
  draft: boolean;
}

export const IMPORT_TYPES = '.json,.txt,.md,.markdown,.docx,.pdf';

const baseName = (file: File) => file.name.replace(/\.[^.]+$/, '') || 'Imported resume';

export async function importFile(file: File, existing: Set<string>): Promise<Imported> {
  if (file.size > MAX_BYTES) throw new ImportError('This file is larger than 40 MB.');
  const extension = /\.([^.]+)$/.exec(file.name)?.[1]?.toLowerCase();
  switch (extension) {
    case 'json':
      return importJson(await file.text(), existing);
    case 'txt':
    case 'md':
    case 'markdown':
      return draft(await file.text(), file);
    case 'docx':
      return draft(await docxText(await file.arrayBuffer()), file);
    case 'pdf': {
      const { pdfText } = await import('../export/extract');
      const text = await pdfText(await file.arrayBuffer()).catch(() => {
        throw new ImportError('This PDF could not be read. It may be damaged or protected.');
      });
      return draft(text, file);
    }
    default:
      throw new ImportError('Choose a JSON, text, Markdown, Word (.docx) or PDF file.');
  }
}

function draft(text: string, file: File): Imported {
  if (!text.trim()) throw new ImportError('No text was found in this file. Scanned documents contain only images.');
  return { docs: [parseResumeText(text, baseName(file))], presets: [], warnings: [], draft: true };
}

export function importJson(source: string, existing: Set<string>): Imported {
  let data: unknown;
  try {
    data = JSON.parse(source);
  } catch {
    throw new ImportError('This file is not valid JSON. It may be incomplete or damaged.');
  }
  if (isBackup(data)) {
    const { results, presets, skipped } = readBackup(data, existing);
    const warnings = results.flatMap((r) => r.warnings);
    if (skipped) warnings.push(`${skipped} item(s) in the backup could not be read.`);
    return { docs: results.map((r) => r.doc), presets, warnings, draft: false };
  }
  if (data && typeof data === 'object' && (data as Record<string, unknown>).app === 'resume-studio-template') {
    return { docs: [], presets: [readPreset(data)], warnings: [], draft: false };
  }
  const { doc, warnings } = migrate(data);
  // Opening the same file twice adds a second document instead of replacing the first.
  const safe = existing.has(doc.id) || doc.kind === 'profile' ? copyDoc(doc, { kind: 'resume', name: doc.name }) : doc;
  return { docs: [safe], presets: [], warnings, draft: false };
}

/** Paragraph text of a Word document. List items are marked so the parser recognises them. */
export async function docxText(data: ArrayBuffer): Promise<string> {
  const { strFromU8, unzipSync } = await import('fflate');
  let xml: Uint8Array | undefined;
  try {
    xml = unzipSync(new Uint8Array(data), {
      filter: (f) => f.name === 'word/document.xml' && f.originalSize <= MAX_XML_BYTES,
    })['word/document.xml'];
  } catch {
    throw new ImportError('This Word file could not be read. It may be damaged.');
  }
  if (!xml) throw new ImportError('This file is not a Word document.');
  const tree = new DOMParser().parseFromString(strFromU8(xml), 'application/xml');
  if (tree.querySelector('parsererror')) throw new ImportError('This Word file could not be read. It may be damaged.');
  const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
  const all = (el: Element | Document, name: string) => [...el.getElementsByTagNameNS(W, name)];
  return all(tree, 'p')
    .map((p) => {
      const text = [...p.getElementsByTagNameNS(W, '*')]
        .map((n) =>
          n.localName === 't'
            ? n.textContent
            : n.localName === 'tab' && n.parentElement?.localName === 'r'
              ? '\t'
              : n.localName === 'br'
                ? '\n'
                : '',
        )
        .join('');
      const style = all(p, 'pStyle')[0]?.getAttributeNS(W, 'val') ?? '';
      const listed = all(p, 'numPr').length > 0 || /^List/.test(style);
      return listed && text.trim() ? `- ${text}` : text;
    })
    .join('\n');
}
