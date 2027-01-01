import type { ComponentChildren, JSX } from 'preact';
import { useId } from 'preact/hooks';

type ButtonProps = Omit<JSX.IntrinsicElements['button'], 'label' | 'icon' | 'size'>;

/** Icon-only button. `label` is both the accessible name and the tooltip. */
export function IconButton({
  label,
  small,
  side,
  class: cls = '',
  children,
  ...rest
}: ButtonProps & { label: string; small?: boolean; side?: 'left' | 'right' | 'up'; class?: string }) {
  return (
    <button
      type="button"
      class={`icon-btn ${small ? 'sm' : ''} ${cls}`}
      aria-label={label}
      data-tip={label}
      data-side={side}
      {...rest}
    >
      {children}
    </button>
  );
}

export function Field({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: (id: string, describedBy: string | undefined) => ComponentChildren;
}) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div class="field">
      <label for={id}>{label}</label>
      {children(id, note ? `${id}-note` : undefined)}
      {note && (
        <span id={`${id}-note`} class={error ? 'error' : 'hint'}>
          {note}
        </span>
      )}
    </div>
  );
}

export function TextField({
  label,
  value,
  onInput,
  hint,
  error,
  ...rest
}: {
  label: string;
  value: string;
  onInput: (value: string) => void;
  hint?: string;
  error?: string;
  type?: 'text' | 'email' | 'tel' | 'url';
  placeholder?: string;
  list?: string;
  maxLength?: number;
  onBlur?: () => void;
  onFocus?: () => void;
}) {
  return (
    <Field label={label} {...(hint && { hint })} {...(error && { error })}>
      {(id, describedBy) => (
        <input
          id={id}
          class="input"
          type="text"
          {...rest}
          value={value}
          aria-describedby={describedBy}
          aria-invalid={!!error}
          onInput={(e) => onInput(e.currentTarget.value)}
        />
      )}
    </Field>
  );
}

export function Check({
  label,
  checked,
  onChange,
  class: cls = '',
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  class?: string;
}) {
  return (
    <label class={`check ${cls}`}>
      <input type="checkbox" checked={checked} onChange={(e) => onChange(e.currentTarget.checked)} />
      {label}
    </label>
  );
}

export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: T;
  options: [value: T, label: ComponentChildren, name?: string][];
  onChange: (value: T) => void;
}) {
  return (
    <div class="segmented" role="group" aria-label={label}>
      {options.map(([v, text, name]) => (
        <button key={v} type="button" aria-pressed={v === value} aria-label={name} onClick={() => onChange(v)}>
          {text}
        </button>
      ))}
    </div>
  );
}
