import { SECTION_TYPES, sectionSpec } from '../../model/sections';
import { editor } from '../../state/editor';
import { useStore } from '../../state/store';
import { Dialog, closeDialog } from '../common/dialog';
import { addSection } from '../editor/actions';

export function AddSectionDialog() {
  const used = useStore(editor, (s) => s.doc?.sections);
  const groups = [...new Set(SECTION_TYPES.map((t) => sectionSpec(t).group))];
  return (
    <Dialog title="Add section">
      {groups.map((g) => (
        <div key={g}>
          <h3 class="small muted" style={{ marginBottom: '4px' }}>
            {g}
          </h3>
          <div class="panel-actions">
            {SECTION_TYPES.filter((t) => sectionSpec(t).group === g).map((t) => (
              <button
                key={t}
                type="button"
                class="btn"
                title={used?.some((s) => s.type === t) ? 'Already in this document' : undefined}
                onClick={() => {
                  closeDialog();
                  addSection(t);
                }}
              >
                {sectionSpec(t).label}
              </button>
            ))}
          </div>
        </div>
      ))}
    </Dialog>
  );
}
