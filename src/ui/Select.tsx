import { useId, useState, type KeyboardEvent, type ReactNode } from 'react';
import { cx, INPUT, SearchField } from './components';
import { Icon } from './icons';
import { Popover } from './Popover';

/** With more choices than this, typing narrows them. */
const SEARCH_FROM = 10;

/** Up and down walk through the search field and the choices below it. */
export function walk(e: KeyboardEvent<HTMLElement>, stop: string) {
  const by = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
  if (!by) return;
  e.preventDefault();
  const stops = [...e.currentTarget.querySelectorAll<HTMLElement>(stop)];
  stops[stops.indexOf(document.activeElement as HTMLElement) + by]?.focus();
}

/** One choice out of many, in a list that looks like the rest of the app. */
export function Select({
  label,
  value,
  options,
  onChange,
  look,
}: {
  label: string;
  value: string;
  options: readonly (readonly [string, string])[];
  onChange: (value: string) => void;
  /** Replaces the field look, for a choice that is also a title. */
  look?: { className: string; children: (name: string) => ReactNode };
}) {
  const id = useId();
  const name = options.find(([key]) => key === value)?.[1] ?? 'Choose';
  return (
    <div className={cx('min-w-0', look && 'flex-1')}>
      {!look && (
        <span aria-hidden className="mb-1.5 block text-sm text-soft">
          {label}
        </span>
      )}
      <Popover
        id={id}
        label={label}
        className={look?.className ?? cx(INPUT, 'flex items-center justify-between gap-3 text-left')}
        button={
          <>
            <span className="sr-only">{label}: </span>
            {look ? look.children(name) : <span className="truncate">{name}</span>}
            <Icon name="down" size={16} className="text-soft" />
          </>
        }
      >
        {(close) => (
          <Options
            label={label}
            value={value}
            options={options}
            onPick={(next) => {
              onChange(next);
              close();
            }}
          />
        )}
      </Popover>
    </div>
  );
}

function Options({
  label,
  value,
  options,
  onPick,
}: {
  label: string;
  value: string;
  options: readonly (readonly [string, string])[];
  onPick: (value: string) => void;
}) {
  const [query, setQuery] = useState('');
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = options.filter(([, name]) => words.every((w) => name.toLowerCase().includes(w)));
  const search = options.length > SEARCH_FROM;
  return (
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions -- arrows only move the focus
    <div
      className="w-[min(22rem,calc(100vw-2.5rem))]"
      onKeyDown={(e) => {
        walk(e, 'input, [role=option]');
        if (e.key === 'Enter' && e.target instanceof HTMLInputElement) {
          e.preventDefault();
          if (shown[0]) onPick(shown[0][0]);
        }
      }}
    >
      {search && (
        <div className="mb-2 flex">
          <SearchField label={`Search ${label.toLowerCase()}`} value={query} onChange={setQuery} />
        </div>
      )}
      <div role="listbox" aria-label={label} className="max-h-80 overflow-y-auto overscroll-contain">
        {shown.map(([key, name]) => (
          <button
            key={key}
            type="button"
            role="option"
            aria-selected={key === value}
            data-first={!search && key === value ? '' : undefined}
            className={cx(
              'flex min-h-11 w-full items-center justify-between gap-3 rounded-2xl px-4 py-2 text-left hover:bg-raised focus-visible:-outline-offset-2',
              key === value && 'font-semibold',
            )}
            onClick={() => onPick(key)}
          >
            {name}
            {key === value && <Icon name="check" size={18} />}
          </button>
        ))}
      </div>
      {!shown.length && <p className="px-4 py-3 text-soft">No matches. Try fewer letters.</p>}
    </div>
  );
}
