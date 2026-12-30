import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { formatDate } from '../domain/dates';
import { heaviestLb } from '../domain/journey';
import { UNSORTED_ID } from '../domain/library';
import { yearRecap } from '../domain/recap';
import { fmt } from '../domain/units';
import { AddPlaceholder } from './AddPlaceholder';
import { MonthBars } from './charts';
import { Button, Card, cx, Empty, IconButton, Num, Page, ROW_LINK, Stat } from './components';
import { useData } from './data';
import { Icon } from './icons';
import { lbText } from './format';
import { MuscleSets } from './MuscleSets';
import { SetNumbers } from './SetLine';

/** Orange if no other year has a heavier one. */
function HeaviestSet({ top }: { top: ReturnType<typeof yearRecap>['heaviest'][number] }) {
  const { history, exercises } = useData();
  const exercise = exercises.get(top.exerciseId);
  const best = exercise && top.loadLb >= heaviestLb(history, exercise);
  return <SetNumbers set={top.set} exercise={exercise} best={best} />;
}

export default function RecapPage() {
  const { history, exercises, weighIns, settings, today } = useData();
  const thisYear = Number(today.slice(0, 4));
  const [year, setYear] = useState(thisYear);
  const [adding, setAdding] = useState(false);
  const r = useMemo(
    () =>
      yearRecap(year, {
        sessions: history,
        exercises,
        weighIns,
        fallbackBodyweightLb: settings.fallbackBodyweightLb,
      }),
    [year, history, exercises, weighIns, settings.fallbackBodyweightLb],
  );
  const name = (id: string) => exercises.get(id)?.name ?? '';
  return (
    <Page
      title="Year Recap"
      action={
        <div className="flex items-center rounded-full bg-raised p-1">
          <IconButton
            icon="left"
            label={`Show ${year - 1}`}
            className="size-10 hover:bg-press"
            onClick={() => setYear(year - 1)}
          />
          <span aria-live="polite" className="big w-16 text-center text-2xl">
            {year}
          </span>
          <IconButton
            icon="right"
            label={`Show ${year + 1}`}
            className="size-10 hover:bg-press"
            disabled={year >= thisYear}
            onClick={() => setYear(year + 1)}
          />
        </div>
      }
    >
      <Card className="sm:p-8">
        <dl className="grid grid-cols-[auto_1fr] gap-x-10 gap-y-8 @4xl:grid-cols-4">
          <Stat
            label="Workouts"
            value={r.logged + r.placeholders}
            note={r.placeholders > 0 && `${r.placeholders} not logged`}
          />
          <Stat label="Sets" value={fmt(r.sets)} />
          <Stat label="Reps" value={fmt(r.reps)} />
          <Stat label="Volume" value={lbText(r.volumeLb, settings.displayUnit, 0)} />
        </dl>
      </Card>
      <Card
        title="Workouts per month"
        action={
          <Button onClick={() => setAdding(true)}>
            <Icon name="plus" size={18} />
            Unlogged workout
          </Button>
        }
      >
        <MonthBars months={r.perMonth} />
      </Card>
      <div className="grid items-start gap-5 @4xl:grid-cols-2">
        <Ranking
          title="Top 5 Favorite Lifts"
          empty="No sets in this year."
          rows={r.favorites
            .filter((x) => x.exerciseId !== UNSORTED_ID)
            .slice(0, 5)
            .map((x) => ({
              id: x.exerciseId,
              name: name(x.exerciseId),
              value: <Num>{`${x.sets} sets`}</Num>,
              note: `${x.sessions} ${x.sessions === 1 ? 'session' : 'sessions'}`,
            }))}
        />
        <Ranking
          title="Top 5 Heaviest Lifts"
          empty="No finished sets in this year."
          rows={r.heaviest
            .filter((x) => x.exerciseId !== UNSORTED_ID)
            .slice(0, 5)
            .map((x) => ({
              id: x.exerciseId,
              name: name(x.exerciseId),
              value: <HeaviestSet top={x} />,
              note: formatDate(x.date),
            }))}
        />
      </div>
      <MuscleSets year={year} />
      {adding && <AddPlaceholder onClose={() => setAdding(false)} />}
    </Page>
  );
}

function Ranking({
  title,
  rows,
  empty,
}: {
  title: string;
  empty: string;
  rows: { id: string; name: string; value: ReactNode; note: string }[];
}) {
  return (
    <Card flush title={title}>
      {!rows.length && (
        <div className="px-5 pb-5 sm:px-6">
          <Empty>{empty}</Empty>
        </div>
      )}
      <ol className="pb-2 empty:hidden">
        {rows.map((r) => (
          <li key={r.id}>
            <Link to={`/lifts/${r.id}`} className={cx(ROW_LINK, 'justify-between')}>
              <span className="min-w-0">
                <span className="block truncate font-medium">{r.name}</span>
                <span className="block text-sm text-soft">{r.note}</span>
              </span>
              <span className="big shrink-0 text-2xl">{r.value}</span>
            </Link>
          </li>
        ))}
      </ol>
    </Card>
  );
}
