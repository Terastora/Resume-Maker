import { Bold, Italic, Link, List, ListOrdered, RemoveFormatting, Underline } from 'lucide-preact';
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { safeUrl } from '../../model/rich';
import { editor } from '../../state/editor';
import { useStore } from '../../state/store';
import { IconButton } from './controls';
import { Dialog, closeDialog, openDialog } from './dialog';
import { fromDom, toDom } from './richDom';

/**
 * `execCommand` is marked deprecated but is implemented by every browser, and is the only way to
 * change editable content that keeps the caret and input methods working without an editor library.
 */
const command = (name: string, value?: string) => document.execCommand(name, false, value);

function LinkDialog({ initial, onApply }: { initial: string; onApply: (url: string | null) => void }) {
  const [url, setUrl] = useState(initial);
  const id = useId();
  const invalid = !!url.trim() && !safeUrl(url);
  const finish = (value: string | null) => {
    closeDialog();
    // The dialog gives focus back first, then the text selection is restored.
    requestAnimationFrame(() => onApply(value));
  };
  return (
    <Dialog
      title="Link"
      onSubmit={() => !invalid && finish(url.trim() ? safeUrl(url) : null)}
      footer={
        <>
          {initial && (
            <button type="button" class="btn" onClick={() => finish(null)}>
              Remove link
            </button>
          )}
          <button type="submit" class="btn primary" disabled={invalid || !url.trim()}>
            Apply
          </button>
        </>
      }
    >
      <div class="field">
        <label for={id}>Web or email address</label>
        <input
          id={id}
          class="input"
          autoFocus
          value={url}
          aria-invalid={invalid}
          placeholder="example.com"
          onInput={(e) => setUrl(e.currentTarget.value)}
        />
        {invalid && <span class="error">This is not a valid web or email address.</span>}
      </div>
    </Dialog>
  );
}

export function RichField({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const emitted = useRef<string | null>(null);
  const revision = useStore(editor, (s) => s.revision);
  const lang = useStore(editor, (s) => s.doc?.lang);
  const [active, setActive] = useState('');
  const id = useId();

  // The element owns its content while typing; it is rebuilt only when the value changed elsewhere.
  useLayoutEffect(() => {
    if (value === emitted.current) return;
    ref.current!.replaceChildren(toDom(value));
    emitted.current = value;
  }, [value, revision]);

  const emit = () => {
    const el = ref.current!;
    if (!el.textContent && !el.querySelector('li')) el.replaceChildren();
    const next = fromDom(el);
    if (next === emitted.current) return;
    emitted.current = next;
    onChange(next);
  };

  useEffect(() => {
    const update = () => {
      if (document.activeElement !== ref.current) return setActive('');
      const on = ['bold', 'italic', 'underline', 'insertUnorderedList', 'insertOrderedList'].filter((c) =>
        document.queryCommandState(c),
      );
      setActive(on.join(' '));
    };
    document.addEventListener('selectionchange', update);
    return () => document.removeEventListener('selectionchange', update);
  }, []);

  const run = (name: string, arg?: string) => {
    ref.current!.focus();
    command('styleWithCSS', 'false');
    command(name, arg);
    emit();
  };

  const link = () => {
    const selection = getSelection()!;
    if (!selection.rangeCount || !ref.current!.contains(selection.anchorNode)) {
      ref.current!.focus();
      selection.selectAllChildren(ref.current!);
    }
    const existing = selection.anchorNode?.parentElement?.closest('a') ?? null;
    if (existing) selection.selectAllChildren(existing);
    const range = selection.getRangeAt(0).cloneRange();
    openDialog(
      <LinkDialog
        initial={existing?.getAttribute('href') ?? ''}
        onApply={(url) => {
          ref.current!.focus();
          selection.removeAllRanges();
          selection.addRange(range);
          if (!url) command('unlink');
          else if (range.collapsed) {
            // Without selected text the address itself becomes the link text.
            const a = document.createElement('a');
            a.href = url;
            a.textContent = url.replace(/^(https?:\/\/|mailto:)/, '');
            command('insertHTML', a.outerHTML);
          } else command('createLink', url);
          emit();
        }}
      />,
    );
  };

  const tool = (name: string, title: string, icon: preact.ComponentChildren) => (
    <IconButton
      label={title}
      small
      side="up"
      aria-pressed={active.split(' ').includes(name)}
      onPointerDown={(e) => e.preventDefault()}
      onClick={() => run(name)}
    >
      {icon}
    </IconButton>
  );

  return (
    <div class="field">
      <span class="label" id={id}>
        {label}
      </span>
      <div>
        <div class="rich-tools" role="group" aria-label={`Formatting for ${label}`}>
          {tool('bold', 'Bold (Ctrl+B)', <Bold size={15} />)}
          {tool('italic', 'Italic (Ctrl+I)', <Italic size={15} />)}
          {tool('underline', 'Underline (Ctrl+U)', <Underline size={15} />)}
          {tool('insertUnorderedList', 'Bullet list', <List size={15} />)}
          {tool('insertOrderedList', 'Numbered list', <ListOrdered size={15} />)}
          <IconButton label="Link (Ctrl+K)" small side="up" onPointerDown={(e) => e.preventDefault()} onClick={link}>
            <Link size={15} />
          </IconButton>
          <IconButton
            label="Clear formatting"
            small
            side="up"
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => {
              run('removeFormat');
              run('unlink');
            }}
          >
            <RemoveFormatting size={15} />
          </IconButton>
        </div>
        <div
          ref={ref}
          class="rich"
          role="textbox"
          aria-multiline="true"
          aria-labelledby={id}
          contentEditable
          lang={lang}
          spellcheck
          data-placeholder={placeholder}
          onFocus={() => command('defaultParagraphSeparator', 'p')}
          onInput={emit}
          onKeyDown={(e) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
              e.preventDefault();
              link();
            }
          }}
          onPaste={(e) => {
            e.preventDefault();
            const text = e.clipboardData?.getData('text/plain') ?? '';
            const lines = text.replace(/\r/g, '').split('\n');
            // Pasted bullets become real list items.
            if (lines.length > 1 && lines.some((l) => /^\s*([•▪◦‣*-]|\d+[.)])\s+/.test(l))) {
              const source = lines
                .map((l) =>
                  l
                    .replace(/([\\_[\]])/g, '\\$1')
                    .replace(/^\s*[•▪◦‣*-]\s+/, '- ')
                    .replace(/^\s*(\d+)[.)]\s+/, '$1. '),
                )
                .join('\n');
              const holder = document.createElement('div');
              holder.append(toDom(source));
              command('insertHTML', holder.innerHTML);
            } else command('insertText', text);
          }}
          onDrop={(e) => e.preventDefault()}
        />
      </div>
    </div>
  );
}
