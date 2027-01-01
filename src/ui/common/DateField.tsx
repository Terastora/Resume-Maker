import { useEffect, useRef, useState } from 'preact/hooks';
import { formatDate, isRecognisedDate, parseDate } from '../../model/dates';
import { TextField } from './controls';

/** Accepts dates in any common form ("May 2024", "5/2024", "2024") and stores them as ISO partial dates. */
export function DateField({
  label,
  value,
  onChange,
  error,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  const shown = formatDate(value, value.split('-').length === 3 ? 'D MMM YYYY' : 'MMM YYYY');
  const [text, setText] = useState(shown);
  const committed = useRef(value);
  useEffect(() => {
    if (value === committed.current) return;
    committed.current = value;
    setText(shown);
  }, [value, shown]);
  return (
    <TextField
      label={label}
      value={text}
      placeholder="May 2024"
      {...(error && { error })}
      {...(!isRecognisedDate(value) && { hint: 'Shown exactly as typed.' })}
      onInput={(v) => {
        setText(v);
        committed.current = parseDate(v) ?? v.trim();
        onChange(committed.current);
      }}
      onBlur={() => setText(shown)}
    />
  );
}
