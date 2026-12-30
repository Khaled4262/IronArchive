import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import {
  addDays,
  addMonths,
  formatDate,
  formatDay,
  isIsoDate,
  LONG_MONTHS,
  monthGrid,
  monthName,
  monthOf,
  WEEKDAYS,
  weekday,
} from '../domain/dates';
import { Button, cx, IconButton, INPUT } from './components';
import { useData } from './data';
import { Icon } from './icons';
import { Popover } from './Popover';

interface CalendarProps {
  value: string;
  /** The last day that can be picked. */
  max?: string;
  /** Days with something on them get a dot. */
  marked?: ReadonlySet<string>;
  onPick: (date: string) => void;
}

interface DateFieldProps extends Omit<CalendarProps, 'onPick'> {
  label: string;
  onChange: (date: string) => void;
  hint?: string;
  /** Shown while there is no date, which is then allowed. */
  empty?: string;
  /** Without the label above, for a line of controls. */
  compact?: boolean;
}

/** A date that opens the app's own calendar. */
export function DateField({ label, value, onChange, hint, empty, compact, ...rest }: DateFieldProps) {
  const id = useId();
  const { today } = useData();
  const shown = !value
    ? (empty ?? 'Choose a date')
    : value === today
      ? `Today, ${formatDate(value)}`
      : value.slice(0, 4) === today.slice(0, 4)
        ? formatDay(value)
        : formatDate(value, true);
  return (
    <div className={compact ? 'inline-block' : undefined}>
      <span id={id} className={compact ? 'sr-only' : 'mb-1.5 block text-sm text-soft'}>
        {label}
      </span>
      <Popover
        id={`${id}b`}
        label={`Calendar, ${label}`}
        className={
          compact
            ? 'inline-flex min-h-11 items-center gap-2 rounded-full bg-raised px-4 font-medium hover:bg-press'
            : cx(INPUT, 'flex items-center gap-3 text-left')
        }
        button={
          <>
            <Icon name="calendar" size={18} className="text-soft" />
            <span className="sr-only">{label}: </span>
            <span className={cx('truncate', !value && 'text-soft')}>{shown}</span>
          </>
        }
      >
        {(close) => {
          const pick = (date: string) => {
            onChange(date);
            close();
          };
          return (
            <>
              <Calendar value={value} onPick={pick} {...rest} />
              <div className="mt-2 flex justify-between gap-2 border-t border-line pt-2">
                {empty ? (
                  <Button look="quiet" onClick={() => pick('')}>
                    {empty}
                  </Button>
                ) : (
                  <span />
                )}
                <Button look="quiet" onClick={() => pick(today)}>
                  Today
                </Button>
              </div>
            </>
          );
        }}
      </Popover>
      {hint && <p className="mt-1.5 text-sm text-soft">{hint}</p>}
    </div>
  );
}

const STEPS: Record<string, (date: string) => string> = {
  ArrowLeft: (d) => addDays(d, -1),
  ArrowRight: (d) => addDays(d, 1),
  ArrowUp: (d) => addDays(d, -7),
  ArrowDown: (d) => addDays(d, 7),
  Home: (d) => addDays(d, -weekday(d)),
  End: (d) => addDays(d, 6 - weekday(d)),
  PageUp: (d) => sameDay(d, addMonths(monthOf(d), -1)),
  PageDown: (d) => sameDay(d, addMonths(monthOf(d), 1)),
};
/** The same day in another month, or its last one. */
const sameDay = (date: string, month: string) => {
  const day = `${month}${date.slice(7)}`;
  return isIsoDate(day) ? day : addDays(`${addMonths(month, 1)}-01`, -1);
};

const CELL = 'flex size-10 items-center justify-center rounded-full transition-colors duration-150';

function Calendar({ value, max, marked, onPick }: CalendarProps) {
  const { today } = useData();
  /** The day the arrow keys are on. */
  const [at, setAt] = useState(value || (max && max < today ? max : today));
  const [month, setMonth] = useState(monthOf(at));
  const [months, setMonths] = useState(false);
  const moved = useRef(false);
  const grid = useRef<HTMLTableElement>(null);
  const year = Number(month.slice(0, 4));
  const allowed = (date: string) => !max || date <= max;
  useEffect(() => {
    if (moved.current) grid.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus();
    moved.current = false;
  }, [at, month]);

  const go = (to: string) => {
    setMonth(to);
    setAt(allowed(sameDay(at, to)) ? sameDay(at, to) : max!);
  };
  const onKeyDown = (e: KeyboardEvent) => {
    const next = STEPS[e.key]?.(at);
    if (!next) return;
    e.preventDefault();
    if (!allowed(next)) return;
    moved.current = true;
    setAt(next);
    setMonth(monthOf(next));
  };
  const head = (
    <div className="flex items-center justify-between">
      <IconButton
        icon="left"
        label={months ? 'Year before' : 'Month before'}
        onClick={() => go(addMonths(month, months ? -12 : -1))}
      />
      <button
        type="button"
        aria-expanded={months}
        aria-label={
          months
            ? `${year}, back to days`
            : `${LONG_MONTHS[Number(month.slice(5)) - 1]} ${year}, choose a month`
        }
        className="inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-lg font-semibold hover:bg-raised"
        onClick={() => setMonths(!months)}
      >
        {!months && LONG_MONTHS[Number(month.slice(5)) - 1]} {year}
        <Icon name="down" size={14} className={cx('transition-transform', months && 'rotate-180')} />
      </button>
      <IconButton
        icon="right"
        label={months ? 'Year after' : 'Month after'}
        disabled={
          Boolean(max) && (months ? `${year + 1}` > max!.slice(0, 4) : addMonths(month, 1) > monthOf(max!))
        }
        onClick={() => go(addMonths(month, months ? 12 : 1))}
      />
    </div>
  );
  if (months)
    return (
      <div className="w-70">
        {head}
        <div className="grid h-68 grid-cols-3 content-evenly gap-1">
          {LONG_MONTHS.map((name, i) => {
            const own = `${year}-${String(i + 1).padStart(2, '0')}`;
            return (
              <button
                key={name}
                type="button"
                aria-label={`${monthName(i + 1)} ${year}`}
                aria-pressed={own === monthOf(value || today)}
                disabled={Boolean(max) && own > monthOf(max!)}
                className={cx(
                  'min-h-12 rounded-full transition-colors disabled:opacity-30',
                  own === monthOf(value || today)
                    ? 'bg-ink font-semibold text-bg'
                    : 'enabled:hover:bg-raised',
                )}
                onClick={() => {
                  go(own);
                  setMonths(false);
                }}
              >
                {monthName(i + 1)}
              </button>
            );
          })}
        </div>
      </div>
    );
  return (
    <div className="w-70">
      {head}
      <table
        ref={grid}
        role="grid"
        aria-label={`${LONG_MONTHS[Number(month.slice(5)) - 1]} ${year}`}
        onKeyDown={onKeyDown}
      >
        <thead>
          <tr>
            {WEEKDAYS.map((d) => (
              <th key={d} scope="col" className="h-8 w-10 text-xs font-medium text-soft">
                <abbr title={d} className="no-underline">
                  {d.slice(0, 2)}
                </abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {monthGrid(month).map((week, i) => (
            <tr key={i}>
              {week.map((date, j) =>
                date ? (
                  <td key={date} aria-selected={date === value} className="p-0">
                    <button
                      type="button"
                      tabIndex={date === at ? 0 : -1}
                      data-first={date === at ? '' : undefined}
                      disabled={!allowed(date)}
                      aria-label={`${formatDay(date)}, ${date.slice(0, 4)}${marked?.has(date) ? ', has an entry' : ''}`}
                      aria-current={date === today ? 'date' : undefined}
                      className={cx(
                        CELL,
                        'relative disabled:text-soft/40',
                        date === value ? 'bg-ink font-semibold text-bg' : 'enabled:hover:bg-raised',
                        date === today && date !== value && 'font-semibold ring-1 ring-inset ring-control',
                      )}
                      onClick={() => onPick(date)}
                    >
                      {Number(date.slice(8))}
                      {marked?.has(date) && (
                        <span
                          aria-hidden
                          className="absolute bottom-1.5 size-1 rounded-full bg-current opacity-70"
                        />
                      )}
                    </button>
                  </td>
                ) : (
                  <td key={j} className="size-10 p-0" />
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
