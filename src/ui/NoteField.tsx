import { useState } from 'react';
import { AREA, cx, TextField } from './components';

/** Saves on every change and keeps what is being typed on screen while it does. */
export function NoteField({
  label,
  value,
  onSave,
  multiline,
}: {
  label: string;
  value: string | undefined;
  onSave: (value: string | undefined) => void;
  multiline?: boolean;
}) {
  const [draft, setDraft] = useState(value ?? '');
  const save = (text: string) => {
    setDraft(text);
    const clean = (multiline ? text : text.replace(/\n/g, ' ')).trim();
    onSave(clean || undefined);
  };
  if (!multiline) return <TextField label={label} value={draft} onChange={save} />;
  return (
    <label className="block text-sm text-soft">
      {label}
      <textarea
        value={draft}
        onChange={(e) => save(e.target.value)}
        className={cx(AREA, 'mt-1.5 field-sizing-content text-base')}
      />
    </label>
  );
}
