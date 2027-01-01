import { X } from 'lucide-preact';
import type { ComponentChildren, VNode } from 'preact';
import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { createStore, useStore } from '../../state/store';
import { IconButton } from './controls';

const store = createStore<{ stack: { id: number; node: VNode }[] }>({ stack: [] });
let nextId = 0;

export function openDialog(node: VNode): void {
  store.set({ stack: [...store.get().stack, { id: ++nextId, node }] });
}

export const closeDialog = (): void => store.set({ stack: store.get().stack.slice(0, -1) });

export const isDialogOpen = (): boolean => store.get().stack.length > 0;

export function DialogHost() {
  const stack = useStore(store, (s) => s.stack);
  return (
    <>
      {stack.map((d) => (
        <div key={d.id}>{d.node}</div>
      ))}
    </>
  );
}

/** Modal dialog. The native element provides focus containment, Escape and focus restoration. */
export function Dialog({
  title,
  children,
  footer,
  wide,
  onSubmit,
}: {
  title: string;
  children: ComponentChildren;
  footer?: ComponentChildren;
  wide?: boolean;
  onSubmit?: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const el = ref.current!;
    const origin = document.activeElement as HTMLElement | null;
    el.showModal();
    return () => {
      el.close();
      origin?.focus({ preventScroll: true });
    };
  }, []);
  const content = (
    <>
      <div class="dialog-body">{children}</div>
      {footer && <div class="dialog-foot">{footer}</div>}
    </>
  );
  return (
    <dialog
      ref={ref}
      class={wide ? 'wide' : ''}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        closeDialog();
      }}
    >
      <div class="dialog-head">
        <h2 id={id}>{title}</h2>
        <IconButton label="Close" side="left" onClick={closeDialog}>
          <X size={18} />
        </IconButton>
      </div>
      {onSubmit ? (
        <form
          style={{ display: 'contents' }}
          onSubmit={(e) => {
            e.preventDefault();
            onSubmit();
          }}
        >
          {content}
        </form>
      ) : (
        content
      )}
    </dialog>
  );
}

export const CancelButton = () => (
  <button type="button" class="btn" onClick={closeDialog}>
    Cancel
  </button>
);

/** Asks before an action that cannot be undone. */
export function confirmAction(o: { title: string; message: string; action: string; run: () => void }): void {
  openDialog(
    <Dialog
      title={o.title}
      onSubmit={() => {
        closeDialog();
        o.run();
      }}
      footer={
        <>
          <CancelButton />
          <button type="submit" class="btn danger">
            {o.action}
          </button>
        </>
      }
    >
      <p>{o.message}</p>
    </Dialog>,
  );
}

function PromptDialog({
  title,
  label,
  value,
  action,
  run,
}: {
  title: string;
  label: string;
  value: string;
  action: string;
  run: (v: string) => void;
}) {
  const [text, setText] = useState(value);
  const id = useId();
  return (
    <Dialog
      title={title}
      onSubmit={() => {
        if (!text.trim()) return;
        closeDialog();
        run(text.trim());
      }}
      footer={
        <>
          <CancelButton />
          <button type="submit" class="btn primary" disabled={!text.trim()}>
            {action}
          </button>
        </>
      }
    >
      <div class="field">
        <label for={id}>{label}</label>
        <input
          id={id}
          class="input"
          value={text}
          autoFocus
          onFocus={(e) => e.currentTarget.select()}
          onInput={(e) => setText(e.currentTarget.value)}
        />
      </div>
    </Dialog>
  );
}

export const promptText = (o: {
  title: string;
  label: string;
  value: string;
  action: string;
  run: (v: string) => void;
}): void => openDialog(<PromptDialog {...o} />);
