/** Reads the text back out of a PDF, in the order a text extractor encounters it. */
import { toPlainText } from './text';
import type { ResumeDoc } from '../model/types';
import { exportPdf } from './pdf';

export async function pdfText(data: ArrayBuffer): Promise<string> {
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]);
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
  const task = pdfjs.getDocument({ data });
  const file = await task.promise;
  try {
    const pages: string[] = [];
    for (let n = 1; n <= file.numPages; n++) {
      const { items } = await (await file.getPage(n)).getTextContent();
      let text = '';
      let lastY: number | undefined;
      for (const item of items) {
        if (!('str' in item)) continue;
        const y = item.transform[5] as number;
        if (lastY !== undefined && Math.abs(y - lastY) > 2 && !text.endsWith('\n')) text += '\n';
        text += item.str + (item.hasEOL ? '\n' : '');
        if (item.str.trim()) lastY = y;
      }
      pages.push(text);
    }
    return pages
      .join('\n')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n{2,}/g, '\n')
      .trim();
  } finally {
    await task.destroy();
  }
}

export interface ExtractionReport {
  text: string;
  /** Words in the document that do not appear in the extracted text. */
  missing: string[];
  /** Section headings whose order differs between the editor and the PDF. */
  reordered: boolean;
}

const words = (s: string) => s.toLocaleLowerCase().match(/[\p{L}\p{N}][\p{L}\p{N}@.+#/-]*/gu) ?? [];

/** Exports the document, extracts its text and compares both. */
export async function checkExtraction(doc: ResumeDoc): Promise<ExtractionReport> {
  const { blob } = await exportPdf(doc);
  const text = await pdfText(await blob.arrayBuffer());
  const squeezed = text.toLocaleLowerCase().replace(/\s+/g, '');
  // Long words may be divided between lines, so spaces are ignored when looking for them.
  const missing = [...new Set(words(toPlainText(doc)))].filter((w) => !squeezed.includes(w));
  const lower = text.toLocaleLowerCase();
  const positions = doc.sections
    .filter((s) => s.visible && s.title)
    .map((s) =>
      lower.search(
        new RegExp(
          `(^|\\n)${s.title
            .trim()
            .toLocaleLowerCase()
            .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(\\n|$)`,
        ),
      ),
    )
    .filter((p) => p >= 0);
  return { text, missing, reordered: positions.some((p, i) => i > 0 && p < positions[i - 1]!) };
}
