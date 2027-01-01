import type { ComponentChildren } from 'preact';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { createStore, useStore } from '../../state/store';
import { IconButton } from './controls';

export type MenuItem =
  | {
      label: string;
      run: () => void;
      icon?: ComponentChildren;
      shortcut?: string;
      disabled?: boolean;
      danger?: boolean;
      checked?: boolean;
    }
  | { group: string }
  | 'separator';

interface OpenMenu {
  items: MenuItem[];
  label: string;
  anchor: DOMRect;
  /** Restored when the menu closes. */
  origin: HTMLElement | null;
}

const store = createStore<{ menu: OpenMenu | null }>({ menu: null });

const openMenu = (items: MenuItem[], label: string, anchor: DOMRect) =>
  store.set({ menu: { items, label, anchor, origin: document.activeElement as HTMLElement | null } });

/** Opens the same items at the pointer. Every item must also be reachable from a visible button. */
export function openContextMenu(e: MouseEvent, items: MenuItem[], label: string): void {
  e.preventDefault();
  openMenu(items, label, new DOMRect(e.clientX, e.clientY, 0, 0));
}

function close(restore = true): void {
  const { menu } = store.get();
  store.set({ menu: null });
  if (restore) menu?.origin?.focus({ preventScroll: true });
}

/** Renders the open menu, if any. Mounted once. */
export function MenuHost() {
  const menu = useStore(store, (s) => s.menu);
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: 0, top: 0 });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!menu || !el) return;
    const { width, height } = el.getBoundingClientRect();
    const MARGIN = 8;
    const below = menu.anchor.bottom + 4;
    const fits = below + height <= innerHeight - MARGIN;
    setPosition({
      left: Math.max(MARGIN, Math.min(menu.anchor.left, innerWidth - width - MARGIN)),
      top: fits ? below : Math.max(MARGIN, menu.anchor.top - height - 4),
    });
    el.querySelector<HTMLElement>('button:not(:disabled)')?.focus();
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const outside = (e: Event) => {
      if (!ref.current?.contains(e.target as Node)) close(false);
    };
    const hide = () => close(false);
    addEventListener('pointerdown', outside, true);
    addEventListener('resize', hide);
    return () => {
      removeEventListener('pointerdown', outside, true);
      removeEventListener('resize', hide);
    };
  }, [menu]);

  if (!menu) return null;

  const onKeyDown = (e: KeyboardEvent) => {
    const buttons = [...ref.current!.querySelectorAll<HTMLElement>('button:not(:disabled)')];
    const at = buttons.indexOf(document.activeElement as HTMLElement);
    const go = (i: number) => buttons[(i + buttons.length) % buttons.length]?.focus();
    if (e.key === 'ArrowDown') go(at + 1);
    else if (e.key === 'ArrowUp') go(at - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(-1);
    else if (e.key === 'Escape' || e.key === 'Tab') close();
    else if (e.key.length === 1 && /\S/.test(e.key) && !e.ctrlKey && !e.metaKey) {
      const rest = [...buttons.slice(at + 1), ...buttons.slice(0, at + 1)];
      rest.find((b) => b.textContent?.trim().toLowerCase().startsWith(e.key.toLowerCase()))?.focus();
    } else return;
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <div
      ref={ref}
      class="menu"
      role="menu"
      aria-label={menu.label}
      style={{ left: `${position.left}px`, top: `${position.top}px` }}
      onKeyDown={onKeyDown}
    >
      {menu.items.map((item, i) =>
        item === 'separator' ? (
          <hr key={i} />
        ) : 'group' in item ? (
          <div key={i} class="group" role="presentation">
            {item.group}
          </div>
        ) : (
          <button
            key={i}
            type="button"
            role={item.checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
            aria-checked={item.checked}
            disabled={item.disabled}
            class={item.danger ? 'danger' : ''}
            onClick={() => {
              close();
              item.run();
            }}
          >
            {item.icon}
            {item.checked !== undefined && <span aria-hidden="true">{item.checked ? '✓' : '\u2002'}</span>}
            <span>{item.label}</span>
            {item.shortcut && <kbd>{item.shortcut}</kbd>}
          </button>
        ),
      )}
    </div>
  );
}

const toggle = (e: MouseEvent, items: () => MenuItem[], label: string) => {
  const button = e.currentTarget as HTMLElement;
  if (store.get().menu?.label === label && store.get().menu?.origin === button) return close();
  button.focus();
  openMenu(items(), label, button.getBoundingClientRect());
};

const useIsOpen = (label: string, ref: { current: HTMLElement | null }) =>
  useStore(store, (s) => !!s.menu && s.menu.label === label && s.menu.origin === ref.current);

/** Text button that opens a menu. Items are built when opened, so they reflect current state. */
export function MenuButton({
  label,
  items,
  class: cls = 'btn quiet',
  children,
}: {
  label: string;
  items: () => MenuItem[];
  class?: string;
  children?: ComponentChildren;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const open = useIsOpen(label, ref);
  return (
    <button
      ref={ref}
      type="button"
      class={cls}
      aria-haspopup="menu"
      aria-expanded={open}
      onClick={(e) => toggle(e, items, label)}
    >
      {children ?? label}
    </button>
  );
}

export function IconMenu({
  label,
  items,
  children,
  small,
  side,
}: {
  label: string;
  items: () => MenuItem[];
  children: ComponentChildren;
  small?: boolean;
  side?: 'left' | 'right' | 'up';
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const open = useIsOpen(label, ref);
  return (
    <IconButton
      ref={ref}
      label={label}
      {...(small && { small })}
      {...(side && { side })}
      aria-haspopup="menu"
      aria-expanded={open}
      onClick={(e) => toggle(e, items, label)}
    >
      {children}
    </IconButton>
  );
}
