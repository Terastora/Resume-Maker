import { X } from 'lucide-preact';
import { app, dismiss } from '../../state/app';
import { useStore } from '../../state/store';
import { IconButton } from './controls';

export function Notices() {
  const notices = useStore(app, (s) => s.notices);
  return (
    <div class="notices" role="status" aria-live="polite">
      {notices.map((n) => (
        <div key={n.id} class={`notice ${n.kind}`}>
          <span>{n.text}</span>
          {n.action && (
            <button
              type="button"
              class="btn"
              onClick={() => {
                dismiss(n.id);
                n.action!.run();
              }}
            >
              {n.action.label}
            </button>
          )}
          <IconButton label="Dismiss" small side="up" onClick={() => dismiss(n.id)}>
            <X size={16} />
          </IconButton>
        </div>
      ))}
    </div>
  );
}
