import { ChevronRight, CircleAlert, Lightbulb, TriangleAlert } from 'lucide-preact';
import { useId, useMemo, useState } from 'preact/hooks';
import { runChecks, type Finding } from '../../analysis/checks';
import { matchJob, type JobMatch } from '../../analysis/jobMatch';
import { checkExtraction, type ExtractionReport } from '../../export/extract';
import type { ResumeDoc } from '../../model/types';
import { app, errorText, notify, profileOf } from '../../state/app';
import { edit, findEntry, findSection, select } from '../../state/editor';
import { useStore } from '../../state/store';
import { copyEntry } from '../../model/create';
import { layoutStore } from '../editor/layoutStore';

const ICONS = { problem: CircleAlert, warning: TriangleAlert, suggestion: Lightbulb };
const WORDS = { problem: 'Problem', warning: 'Check', suggestion: 'Suggestion' };

export function useFindings(doc: ResumeDoc): Finding[] {
  const facts = useStore(layoutStore, (s) => s.design);
  return useMemo(() => {
    const l = layoutStore.get();
    return runChecks(
      doc,
      l.design ? { pages: l.pages, design: l.design, fitFailed: !!l.fit?.failed, clipped: l.clipped } : undefined,
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- a new design object marks a new layout
  }, [doc, facts]);
}

function List({ findings, onPick }: { findings: Finding[]; onPick: () => void }) {
  return (
    <div>
      {findings.map((f) => {
        const Icon = ICONS[f.severity];
        const content = (
          <>
            <Icon size={15} />
            <span>
              <span class="sr">{WORDS[f.severity]}: </span>
              {f.message}
            </span>
          </>
        );
        return f.section ? (
          <button
            key={f.id}
            type="button"
            class={`finding ${f.severity}`}
            onClick={() => {
              select({ section: f.section!, ...(f.entry && { entry: f.entry }) });
              onPick();
            }}
          >
            {content}
          </button>
        ) : (
          <div key={f.id} class={`finding ${f.severity}`}>
            {content}
          </div>
        );
      })}
    </div>
  );
}

/** Kept while the page is open, never stored. */
const descriptions = new Map<string, string>();

function JobComparison({ doc }: { doc: ResumeDoc }) {
  const id = useId();
  const [text, setText] = useState(descriptions.get(doc.id) ?? '');
  const [match, setMatch] = useState<JobMatch | null>(null);
  const profile = useStore(app, (s) => profileOf(s.docs));
  const compare = () => setMatch(matchJob(text, doc, profile));
  const insert = (entryId: string, sectionId: string) => {
    const from = findSection(profile!, sectionId)!;
    const entry = findEntry(profile!, sectionId, entryId)!;
    edit((d) => {
      const copy = { ...copyEntry(entry), source: { doc: profile!.id, entry: entry.id } };
      const into = d.sections.find((s) => s.type === from.type && s.mode === 'entries');
      if (into) into.entries.push(copy);
      else d.sections.push({ ...from, id: crypto.randomUUID(), entries: [copy] });
    });
    notify(`"${entry.title || 'Entry'}" copied from your profile.`);
  };
  return (
    <div class="pad">
      <div class="field">
        <label for={id}>Job description</label>
        <textarea
          id={id}
          class="input"
          rows={6}
          value={text}
          placeholder="Paste the advertisement here"
          onInput={(e) => {
            setText(e.currentTarget.value);
            descriptions.set(doc.id, e.currentTarget.value);
          }}
        />
        <span class="hint">Compared on this device and not saved.</span>
      </div>
      <div>
        <button type="button" class="btn" disabled={text.trim().length < 20} onClick={compare}>
          Compare
        </button>
      </div>
      {match && (
        <div aria-live="polite" class="field" style={{ gap: '12px' }}>
          <div>
            <h3 class="small">Terms also in your resume</h3>
            {match.present.length ? (
              <ul class="terms">
                {match.present.map((t) => (
                  <li key={t.term}>{t.term}</li>
                ))}
              </ul>
            ) : (
              <p class="small muted">None found.</p>
            )}
          </div>
          <div>
            <h3 class="small">Terms not found in your resume</h3>
            {match.missing.length ? (
              <ul class="terms">
                {match.missing.map((t) => (
                  <li key={t.term} class="muted">
                    {t.term}
                  </li>
                ))}
              </ul>
            ) : (
              <p class="small muted">None.</p>
            )}
          </div>
          {match.inProfile.length > 0 && (
            <div>
              <h3 class="small">Already in your profile</h3>
              {match.inProfile.map((h) => (
                <div class="prop-row" key={`${h.term}${h.entry}`}>
                  <span class="small" style={{ flex: 1 }}>
                    {h.term}: {h.title}
                  </span>
                  {h.entry && (
                    <button type="button" class="btn link" onClick={() => insert(h.entry, h.section)}>
                      Insert
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
          <p class="small muted">
            This compares wording only. A missing term does not mean you lack the qualification, and a matching one does
            not prove it. Add a term only where it truthfully describes your experience.
          </p>
        </div>
      )}
    </div>
  );
}

function TextCheck({ doc }: { doc: ResumeDoc }) {
  const [state, setState] = useState<'idle' | 'busy' | ExtractionReport>('idle');
  const run = () => {
    setState('busy');
    checkExtraction(doc).then(setState, (e: unknown) => {
      setState('idle');
      notify(`The PDF could not be read: ${errorText(e)}`, { kind: 'error' });
    });
  };
  return (
    <div class="pad">
      <p class="small muted">
        Creates the PDF, reads its text back and shows what software that processes applications receives.
      </p>
      <div>
        <button type="button" class="btn" disabled={state === 'busy'} onClick={run}>
          {state === 'busy' ? 'Reading PDF' : 'Read text from PDF'}
        </button>
      </div>
      {typeof state === 'object' && (
        <div class="field" aria-live="polite">
          <p class="small">
            {state.missing.length
              ? `${state.missing.length} ${state.missing.length === 1 ? 'word is' : 'words are'} missing: ${state.missing.slice(0, 8).join(', ')}.`
              : 'Every word is present in the PDF text.'}{' '}
            {state.reordered
              ? 'Sections are read in a different order than in the editor, because of the columns.'
              : 'Sections are read in the expected order.'}
          </p>
          <pre class="extract" tabIndex={0} aria-label="Text extracted from the PDF">
            {state.text}
          </pre>
        </div>
      )}
    </div>
  );
}

export function ReviewTab({ doc, findings, onPick }: { doc: ResumeDoc; findings: Finding[]; onPick: () => void }) {
  const concrete = findings.filter((f) => f.kind !== 'writing');
  const writing = findings.filter((f) => f.kind === 'writing');
  return (
    <div class="panel-scroll">
      <details class="group-box" open>
        <summary>
          <ChevronRight size={15} />
          Content and format ({concrete.length})
        </summary>
        <List findings={concrete} onPick={onPick} />
        {!concrete.length && <p class="pad small muted">No problems found.</p>}
      </details>
      <details class="group-box" open={writing.length > 0}>
        <summary>
          <ChevronRight size={15} />
          Writing ({writing.length})
        </summary>
        <List findings={writing} onPick={onPick} />
        <p class="pad small muted">
          Suggestions come from fixed rules, such as sentence length and opening words. Use your own judgment.
        </p>
      </details>
      <details class="group-box">
        <summary>
          <ChevronRight size={15} />
          Compare with a job description
        </summary>
        <JobComparison key={doc.id} doc={doc} />
      </details>
      <details class="group-box">
        <summary>
          <ChevronRight size={15} />
          Text in the PDF
        </summary>
        <TextCheck key={doc.id} doc={doc} />
      </details>
      <p class="pad small muted">
        Employers use different screening systems and none publishes its rules, so no score is given here.
      </p>
    </div>
  );
}
