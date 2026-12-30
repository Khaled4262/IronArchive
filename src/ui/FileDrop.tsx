import { useState } from 'react';
import { cx } from './components';

/** A file chooser that also takes a drop. The input itself is the whole box, so a tap or Enter opens it. */
export function FileDrop({ fileName, onFile }: { fileName?: string; onFile: (file: File) => void }) {
  const [over, setOver] = useState(false);
  return (
    <label
      className={cx(
        'relative flex min-h-20 cursor-pointer flex-col items-center justify-center gap-0.5 rounded-2xl border-2 border-dashed transition-colors px-4 py-4 text-center focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-ink',
        over ? 'border-ink bg-raised' : 'border-press hover:border-off hover:bg-raised',
      )}
      onDragEnter={() => setOver(true)}
      onDragLeave={() => setOver(false)}
      onDrop={() => setOver(false)}
    >
      <span className="max-w-full truncate font-semibold" title={fileName}>
        {fileName ?? 'Choose a notes file, or drop it here'}
      </span>
      <span className="text-sm text-soft">
        {fileName ? 'Choose another file' : 'Your sessions in .txt or .md, or an exported file'}
      </span>
      <input
        type="file"
        aria-label="Choose a notes file or an exported file"
        accept=".txt,.md,.markdown,.text,.json,text/plain,text/markdown,application/json"
        className="absolute inset-0 cursor-pointer opacity-0"
        onChange={(e) => {
          const file = e.target.files?.[0];
          // The same file can then be chosen again after it was changed.
          e.target.value = '';
          if (file) onFile(file);
        }}
      />
    </label>
  );
}
