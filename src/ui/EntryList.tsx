import { useEffect, useRef, useState, type ReactNode } from 'react';
import { formatDay } from '../domain/dates';
import { Button, Card, cx, Num, ROW_LINK } from './components';
import { useData } from './data';
import { Icon } from './icons';

export interface Entry {
  id: string;
  date: string;
  /** What was measured, where a list holds several things. */
  name?: string;
  value: string;
  remarks?: string;
}

/** Everything written down on a page, newest first, in a box that scrolls. A press opens one for changes. */
export function EntryList({
  title,
  entries,
  form,
  onDelete,
}: {
  title: string;
  /** Oldest first. */
  entries: Entry[];
  form: (id: string) => ReactNode;
  onDelete: (id: string) => void;
}) {
  const [open, setOpen] = useState<string>();
  return (
    <Card flush title={title} action={<span className="text-soft">{entries.length}</span>}>
      {/* Scrolls with the arrow keys once it has focus. */}
      <ul
        aria-label={`${title}, ${entries.length}`}
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        className="max-h-112 overflow-y-auto overscroll-contain pb-2 focus-visible:-outline-offset-2"
      >
        {entries.toReversed().map((entry) => (
          <Row
            key={entry.id}
            entry={entry}
            open={entry.id === open}
            onToggle={() => setOpen(entry.id === open ? undefined : entry.id)}
            onDelete={() => onDelete(entry.id)}
          >
            {entry.id === open && form(entry.id)}
          </Row>
        ))}
      </ul>
    </Card>
  );
}

function Row({
  entry,
  open,
  onToggle,
  onDelete,
  children,
}: {
  entry: Entry;
  open: boolean;
  onToggle: () => void;
  onDelete: () => void;
  children: ReactNode;
}) {
  const { today } = useData();
  const row = useRef<HTMLLIElement>(null);
  const header = useRef<HTMLButtonElement>(null);
  // A new date moves the row, so follow it.
  useEffect(() => {
    if (open) row.current?.scrollIntoView({ block: 'nearest' });
  }, [open, entry.date]);
  const year = entry.date.slice(0, 4);
  return (
    <li ref={row}>
      <button ref={header} type="button" aria-expanded={open} className={ROW_LINK} onClick={onToggle}>
        <span className="min-w-0 flex-1">
          <span className={cx('block', entry.name && 'font-medium')}>
            {entry.name ?? formatDay(entry.date)}
          </span>
          <span className="block text-sm text-soft empty:hidden">
            {[entry.name && formatDay(entry.date), year !== today.slice(0, 4) && year, entry.remarks]
              .filter(Boolean)
              .join(', ')}
          </span>
        </span>
        <span className="big text-3xl">
          <Num>{entry.value}</Num>
        </span>
        <Icon name="right" size={16} className={cx('text-soft transition-transform', open && 'rotate-90')} />
      </button>
      {open && (
        <form
          className="space-y-4 px-5 pb-5 pt-1 sm:px-6"
          onSubmit={(e) => {
            e.preventDefault();
            header.current?.focus();
            onToggle();
          }}
        >
          {children}
          <div className="flex justify-between gap-3">
            <Button look="danger" onClick={onDelete}>
              Delete
            </Button>
            <Button type="submit" className="px-8">
              Done
            </Button>
          </div>
        </form>
      )}
    </li>
  );
}

/** A number that is stored on leaving the field. An empty or impossible one is dropped. */
export function useDraft(valid: (n: number) => boolean, save: (n: number) => void) {
  const [draft, setDraft] = useState<number>();
  return {
    draft,
    setDraft,
    commit: () => {
      if (draft !== undefined && valid(draft)) save(draft);
      setDraft(undefined);
    },
  };
}
