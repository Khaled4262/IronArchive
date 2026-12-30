import { Link } from 'react-router-dom';
import { repo } from '../data/repo';
import type { MuscleGroup } from '../domain/types';
import { fmt } from '../domain/units';
import { weekVolume } from '../domain/volume';
import { LineGraph } from './charts';
import { Card, cx, Empty, IconButton, Page, TEXT_LINK } from './components';
import { useData } from './data';
import { muscleName } from './format';
import { GymJourney } from './GymJourney';
import { useLift, useTrained } from './lift';
import { YearSets } from './MuscleSets';
import { Select } from './Select';
import { SetNumbers } from './SetLine';
import { WeighIn } from './WeighIn';

export function HomePage({ onSearch }: { onSearch: () => void }) {
  const { today, history } = useData();
  return (
    <Page
      title="Home"
      action={
        <IconButton icon="search" label="Search" className="size-11 bg-raised md:hidden" onClick={onSearch} />
      }
    >
      <div className="grid items-start gap-5 @4xl:grid-cols-2">
        <div className="min-w-0 space-y-5">
          <GymJourney />
          {history.length ? (
            <>
              <ThisWeek />
              <ChosenLift />
            </>
          ) : (
            <Card>
              <Empty>
                No sessions yet. Add them in{' '}
                <Link to="/settings" className="text-ink underline underline-offset-4">
                  Settings
                </Link>
                , or paste one here with Ctrl V.
              </Empty>
            </Card>
          )}
        </div>
        <div className="min-w-0 space-y-5">
          <YearSets year={Number(today.slice(0, 4))} />
          <WeighIn />
        </div>
      </div>
    </Page>
  );
}

function ChosenLift() {
  const { settings } = useData();
  const trained = useTrained();
  const id =
    settings.chartExerciseId && trained.some((t) => t.exercise.id === settings.chartExerciseId)
      ? settings.chartExerciseId
      : trained[0]?.exercise.id;
  const lift = useLift(id ?? '');
  if (!id) return null;
  const best = lift.best?.top;
  return (
    <Card aria-label="Chosen lift">
      <div className="flex items-center justify-between gap-4">
        <Select
          label="Lift on the graph"
          value={id}
          options={trained.map(({ exercise }) => [exercise.id, exercise.name] as const)}
          onChange={(chartExerciseId) => void repo.saveSettings({ chartExerciseId })}
          look={{
            className:
              '-ml-3 inline-flex min-h-10 max-w-full items-center gap-2 rounded-full px-3 text-lg font-semibold hover:bg-raised',
            children: (name) => <span className="truncate">{name}</span>,
          }}
        />
        <Link to={`/lifts/${id}`} className={cx(TEXT_LINK, 'shrink-0')}>
          All sets
        </Link>
      </div>
      {best && (
        <p className="big mb-5 mt-3 text-6xl">
          <span className="sr-only">Best </span>
          <SetNumbers set={best} exercise={lift.exercise} best />
        </p>
      )}
      <LineGraph title="Top set" unit={lift.unit} points={lift.load} height={210} />
    </Card>
  );
}

const SHOWN: MuscleGroup[] = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'legs'];

function ThisWeek() {
  const { history, exercises, settings, today } = useData();
  const volume = weekVolume(history, exercises, today);
  return (
    <Card title="Sets this week">
      <dl className="grid grid-cols-3 gap-x-5 gap-y-5">
        {SHOWN.map((g) => {
          const goal = settings.weeklySetTargets[g];
          return (
            <div key={g}>
              <dt className="text-sm text-soft">{muscleName(g)}</dt>
              <dd className="big mt-1 whitespace-nowrap text-4xl sm:text-5xl">
                {fmt(volume.groups[g])}
                {goal && <span className="text-lg font-medium text-soft sm:text-xl"> / {goal}</span>}
              </dd>
              {goal && (
                <dd aria-hidden className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-raised">
                  <span
                    className="block h-full rounded-full bg-ink"
                    style={{ width: `${Math.min(100, (100 * volume.groups[g]) / goal)}%` }}
                  />
                </dd>
              )}
            </div>
          );
        })}
      </dl>
    </Card>
  );
}
