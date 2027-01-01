import { Printer, TriangleAlert } from 'lucide-preact';
import { useMemo, useState } from 'preact/hooks';
import { runChecks } from '../../analysis/checks';
import { toDocx } from '../../export/docx';
import { defaultFilename, download, safeFilename } from '../../export/files';
import { parsePageRange } from '../../export/pageRange';
import { UnsupportedTextError, exportPdf } from '../../export/pdf';
import { printDocument } from '../../export/print';
import { toMarkdown, toPlainText } from '../../export/text';
import type { Design } from '../../model/design';
import type { ResumeDoc } from '../../model/types';
import { errorText, notify } from '../../state/app';
import { editor } from '../../state/editor';
import { useStore } from '../../state/store';
import { resolveDesign } from '../../templates';
import { Check, Field, Segmented, TextField } from '../common/controls';
import { CancelButton, Dialog, closeDialog } from '../common/dialog';
import { layoutStore } from '../editor/layoutStore';

const FORMATS = {
  pdf: ['PDF', 'For applications. Text stays selectable and searchable.'],
  docx: ['Word (DOCX)', 'For editing elsewhere. Keeps content and basic styling, not the exact layout.'],
  txt: ['Plain text', 'For pasting into application forms.'],
  md: ['Markdown', 'Text with simple formatting marks.'],
  json: ['Resume Studio file (JSON)', 'Complete document with photograph. Can be imported again.'],
} as const;
type Format = keyof typeof FORMATS;

export function ExportDialog({ format: initial = 'pdf' }: { format?: Format }) {
  const doc = useStore(editor, (s) => s.doc)!;
  const pages = useStore(layoutStore, (s) => s.pages);
  const facts = useStore(layoutStore, (s) => s);
  const [format, setFormat] = useState<Format>(initial);
  const [name, setName] = useState(defaultFilename(doc));
  const [range, setRange] = useState('');
  const [gray, setGray] = useState(false);
  const [photo, setPhoto] = useState(true);
  const [paper, setPaper] = useState<Design['paper']>(resolveDesign(doc).paper);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ text: string; print?: boolean } | null>(null);

  const design = resolveDesign(doc);
  const source: ResumeDoc = paper === design.paper ? doc : { ...doc, design: { ...doc.design, paper } };
  const selected = parsePageRange(range, pages);
  const problems = useMemo(
    () =>
      runChecks(
        doc,
        facts.design
          ? { pages: facts.pages, design: facts.design, fitFailed: !!facts.fit?.failed, clipped: facts.clipped }
          : undefined,
      ).filter((f) => f.severity === 'problem'),
    [doc, facts],
  );
  const paged = format === 'pdf';

  const print = () => {
    closeDialog();
    // The dialog must be gone before the browser takes its picture of the page.
    requestAnimationFrame(() => printDocument({ grayscale: gray, photo }));
  };

  const run = async () => {
    setBusy(true);
    setError(null);
    const file = `${safeFilename(name)}.${format}`;
    try {
      if (format === 'pdf') {
        const { blob, pageCount } = await exportPdf(source, {
          grayscale: gray,
          photo,
          ...(selected && { pages: selected }),
        });
        download(blob, file);
        notify(`${file} created, ${pageCount} ${pageCount === 1 ? 'page' : 'pages'}.`);
      } else {
        if (format === 'docx') download(toDocx(source), file);
        else if (format === 'txt') download(toPlainText(source), file);
        else if (format === 'md') download(toMarkdown(source), file, 'text/markdown;charset=utf-8');
        else download(JSON.stringify(doc, null, 2), file, 'application/json');
        notify(`${file} created.`);
      }
      closeDialog();
    } catch (e) {
      if (e instanceof UnsupportedTextError) {
        setError({
          print: true,
          text: `The PDF export cannot draw these characters: ${e.characters} Print the document and choose "Save as PDF" instead; the browser can draw them with fonts from your computer.`,
        });
      } else setError({ text: `The file could not be created: ${errorText(e)}` });
      setBusy(false);
    }
  };

  return (
    <Dialog
      title="Export"
      onSubmit={() => void run()}
      footer={
        <>
          {paged && (
            <button type="button" class="btn" onClick={print}>
              <Printer size={15} />
              Print
            </button>
          )}
          <span class="spacer" />
          <CancelButton />
          <button type="submit" class="btn primary" disabled={busy || (paged && selected === null)}>
            {busy ? 'Creating file' : `Export ${format.toUpperCase()}`}
          </button>
        </>
      }
    >
      <div class="choices" role="radiogroup" aria-label="Format">
        {(Object.entries(FORMATS) as [Format, readonly [string, string]][]).map(([key, [title, text]]) => (
          <label class="choice" key={key}>
            <input type="radio" name="format" checked={format === key} onChange={() => setFormat(key)} />
            <span>
              <strong>{title}</strong>
              <span class="small muted">{text}</span>
            </span>
          </label>
        ))}
      </div>
      <TextField label="File name" value={name} onInput={setName} hint={`${safeFilename(name)}.${format}`} />
      {paged && (
        <>
          <div class="cols">
            <Field
              label="Paper size"
              {...(paper !== design.paper && { hint: 'For this export only. Page breaks may change.' })}
            >
              {(id) => (
                <select
                  id={id}
                  class="input"
                  value={paper}
                  onChange={(e) => setPaper(e.currentTarget.value as Design['paper'])}
                >
                  <option value="a4">A4</option>
                  <option value="letter">US Letter</option>
                  <option value="legal">US Legal</option>
                  {design.paper === 'custom' && <option value="custom">Custom</option>}
                </select>
              )}
            </Field>
            <TextField
              label="Pages"
              value={range}
              placeholder="All"
              onInput={setRange}
              {...(selected === null
                ? { error: `Use page numbers from 1 to ${pages}, such as 1-2.` }
                : { hint: 'Example: 1-2, 4' })}
            />
          </div>
          <div class="panel-actions">
            <Segmented
              label="Color"
              value={gray ? 'gray' : 'color'}
              options={[
                ['color', 'Color'],
                ['gray', 'Grayscale'],
              ]}
              onChange={(v) => setGray(v === 'gray')}
            />
            {doc.photo && design.photoShow && <Check label="Include photograph" checked={photo} onChange={setPhoto} />}
          </div>
        </>
      )}
      {problems.length > 0 && (
        <div class="banner">
          <TriangleAlert size={15} />
          <div>
            Worth checking first:
            <ul style={{ margin: 0, paddingInlineStart: '18px' }}>
              {problems.slice(0, 4).map((p) => (
                <li key={p.id}>{p.message}</li>
              ))}
            </ul>
          </div>
        </div>
      )}
      {error && (
        <div class="banner error" role="alert">
          <TriangleAlert size={15} />
          <div>
            {error.text}{' '}
            {error.print && (
              <button type="button" class="btn link" onClick={print}>
                Print now
              </button>
            )}
          </div>
        </div>
      )}
    </Dialog>
  );
}
