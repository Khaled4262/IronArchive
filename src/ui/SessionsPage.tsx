import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatDate, LONG_MONTHS, WEEKDAYS, weekday } from '../domain/dates';
import { DAYS, dayOf, sessionName, type DayId } from '../domain/days';
import type { Exercise, Session } from '../domain/types';
import { AddPlaceholder } from './AddPlaceholder';
import { Button, Card, Choice, Empty, Page, ROW_LINK, SearchField } from './components';
import { useData } from './data';
import { groupBy } from './groupBy';
import { Icon } from './icons';

const names = (s: Session, exercises: Map<string, Exercise>) =>
  [...new Set(s.entries.map((e) => e.nameText ?? exercises.get(e.exerciseId)?.name))].join(', ');

export default function SessionsPage() {
  const { history, exercises } = useData();
  const [day, setDay] = useState<DayId | 'all'>('all');
  const [query, setQuery] = useState('');
  const [adding, setAdding] = useState(false);
  const text = query.trim().toLowerCase();
  const shown = history
    .filter((s) => day === 'all' || dayOf(s, exercises)?.id === day)
    .filter(
      (s) =>
        !text ||
        `${formatDate(s.date, true)} ${s.title ?? ''} ${s.notes ?? ''} ${names(s, exercises)}`
          .toLowerCase()
          .includes(text),
    )
    .reverse();

  return (
    <Page
      title="Sessions"
      action={
        <Button onClick={() => setAdding(true)}>
          <Icon name="plus" size={18} />
          Unlogged workout
        </Button>
      }
    >
      <div className="flex flex-wrap items-center gap-3">
        <Choice
          wrap
          label="Day"
          value={day}
          onChange={setDay}
          options={[['all', 'All'], ...DAYS.map((d) => [d.id, d.name] as const)]}
        />
        <div className="flex min-w-64 flex-1">
          <SearchField label="Search date, exercise or note" value={query} onChange={setQuery} />
        </div>
      </div>
      {!shown.length && (
        <Empty>
          {history.length
            ? 'No session matches. Try fewer letters.'
            : 'No sessions yet. Add one in Settings, under Import Data.'}
        </Empty>
      )}
      {[...groupBy(shown, (s) => s.date.slice(0, 7))].map(([month, list]) => (
        <Card
          key={month}
          flush
          title={`${LONG_MONTHS[Number(month.slice(5)) - 1]} ${month.slice(0, 4)}`}
          action={
            <span className="text-soft">
              {list.length} {list.length === 1 ? 'session' : 'sessions'}
            </span>
          }
        >
          <ul className="pb-2">
            {list.map((s) => (
              <SessionRow key={s.id} session={s} />
            ))}
          </ul>
        </Card>
      ))}
      {adding && <AddPlaceholder onClose={() => setAdding(false)} />}
    </Page>
  );
}

function SessionRow({ session: s }: { session: Session }) {
  const { exercises, prs } = useData();
  const count = useMemo(() => prs.filter((p) => p.sessionId === s.id).length, [prs, s.id]);
  return (
    <li>
      <Link to={`/sessions/${s.id}`} className={ROW_LINK}>
        <span className="w-16 shrink-0">
          <span className="big block whitespace-nowrap text-2xl">{formatDate(s.date)}</span>
          <span className="block text-sm text-soft">{WEEKDAYS[weekday(s.date)]}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{sessionName(s, exercises)}</span>
          <span className="block truncate text-sm text-soft">
            {s.isPlaceholder ? s.notes : names(s, exercises)}
          </span>
        </span>
        {count > 0 && (
          <span className="shrink-0 font-semibold text-accent">
            {count} {count === 1 ? 'PR' : 'PRs'}
          </span>
        )}
        <Icon name="right" size={16} className="text-soft max-sm:hidden" />
      </Link>
    </li>
  );
}
