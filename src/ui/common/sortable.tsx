import { GripVertical } from 'lucide-preact';
import { useRef } from 'preact/hooks';

/**
 * Drag handle for an item in a list. Works with mouse, touch and pen, and with the arrow keys.
 * The item element must carry `data-sort` and be a direct child of the list.
 */
export function Grip({
  label,
  index,
  count,
  onMove,
}: {
  label: string;
  index: number;
  count: number;
  onMove: (from: number, to: number) => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);

  const onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    const handle = ref.current!;
    const item = handle.closest<HTMLElement>('[data-sort]')!;
    const items = [...item.parentElement!.children].filter(
      (c): c is HTMLElement => c instanceof HTMLElement && 'sort' in c.dataset,
    );
    let target = index;
    let moved = false;
    const clear = () => items.forEach((i) => i.classList.remove('drop-before', 'drop-after'));
    const onPointerMove = (m: PointerEvent) => {
      if (!moved && Math.abs(m.clientY - e.clientY) < 4) return;
      moved = true;
      item.classList.add('dragging');
      // Scroll the panel when dragging near its edge.
      const panel = item.closest('.panel-scroll');
      if (panel) {
        const box = panel.getBoundingClientRect();
        const EDGE = 36;
        if (m.clientY < box.top + EDGE) panel.scrollTop -= 12;
        else if (m.clientY > box.bottom - EDGE) panel.scrollTop += 12;
      }
      const before = items.findIndex((i) => {
        const r = i.getBoundingClientRect();
        return m.clientY < r.top + r.height / 2;
      });
      const slot = before < 0 ? items.length : before;
      target = slot > index ? slot - 1 : slot;
      clear();
      if (target !== index) items[target]!.classList.add(target < index ? 'drop-before' : 'drop-after');
    };
    const finish = (commit: boolean) => {
      handle.removeEventListener('pointermove', onPointerMove);
      handle.removeEventListener('pointerup', up);
      handle.removeEventListener('pointercancel', cancel);
      removeEventListener('keydown', escape, true);
      item.classList.remove('dragging');
      clear();
      if (commit && moved && target !== index) onMove(index, target);
    };
    const up = () => finish(true);
    const cancel = () => finish(false);
    const escape = (k: KeyboardEvent) => {
      if (k.key !== 'Escape') return;
      k.stopPropagation();
      finish(false);
    };
    handle.setPointerCapture(e.pointerId);
    handle.addEventListener('pointermove', onPointerMove);
    handle.addEventListener('pointerup', up);
    handle.addEventListener('pointercancel', cancel);
    addEventListener('keydown', escape, true);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const to = e.key === 'ArrowUp' ? index - 1 : e.key === 'ArrowDown' ? index + 1 : -1;
    if (to < 0 || to >= count) return;
    e.preventDefault();
    onMove(index, to);
    // The element is reused after reordering; keep focus on it for repeated presses.
    requestAnimationFrame(() => ref.current?.focus());
  };

  return (
    <button
      ref={ref}
      type="button"
      class="grip"
      aria-label={`Move ${label}, position ${index + 1} of ${count}. Use the up and down arrow keys.`}
      title="Drag to reorder"
      onPointerDown={onPointerDown}
      onKeyDown={onKeyDown}
    >
      <GripVertical size={15} />
    </button>
  );
}
