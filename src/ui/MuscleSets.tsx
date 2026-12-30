import { Link } from 'react-router-dom';
import { fmt } from '../domain/units';
import { LISTED_MUSCLES, setsPer, type ListedMuscle } from '../domain/volume';
import { Card } from './components';
import { useData } from './data';

/** Sets per muscle from Jan 1 to today, or in the whole of a past year. */
function useYearSets(year: number) {
  const { history, exercises } = useData();
  const { groups, byExercise } = setsPer(
    LISTED_MUSCLES,
    history,
    exercises,
    `${year}-01-01`,
    `${year}-12-31`,
  );
  return {
    muscles: Object.keys(groups) as ListedMuscle[],
    groups,
    byExercise,
    most: Math.max(1, ...Object.values(groups)),
  };
}

/** The longest bar is the muscle with the most sets. */
const Bar = ({ share }: { share: number }) => (
  <div aria-hidden className="h-2 rounded-full bg-raised">
    <div className="h-full rounded-full bg-ink" style={{ width: `${100 * share}%` }} />
  </div>
);

/** One line per muscle. */
export function YearSets({ year }: { year: number }) {
  const { muscles, groups, most } = useYearSets(year);
  return (
    <Card title="Sets this year">
      <ul className="grid grid-cols-[auto_1fr_auto] gap-x-4 gap-y-1.5">
        {muscles.map((m) => (
          <li key={m} className="col-span-full grid grid-cols-subgrid items-center">
            <h3 className="font-medium">{m}</h3>
            <Bar share={groups[m] / most} />
            <p className="big text-right text-2xl">{fmt(groups[m])}</p>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** The same, with the exercises behind each number. */
export function MuscleSets({ year }: { year: number }) {
  const { exercises, today } = useData();
  const { muscles, groups, byExercise, most } = useYearSets(year);
  return (
    <Card title={today.startsWith(String(year)) ? 'Sets this year' : `Sets in ${year}`}>
      <ul>
        {muscles.map((m) => (
          <li
            key={m}
            className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-2 border-t border-line py-4 first:border-0 first:pt-0 last:pb-0 @4xl:grid-cols-[8rem_5rem_1fr]"
          >
            <h3 className="font-medium">{m}</h3>
            <p className="big text-right text-3xl">{fmt(groups[m])}</p>
            <div className="min-w-0 @max-4xl:col-span-full">
              <Bar share={groups[m] / most} />
              <p className="mt-2 text-sm text-soft">
                {Object.entries<number>(byExercise[m])
                  .sort((a, b) => b[1] - a[1])
                  .map(([id, n], i) => (
                    <span key={id}>
                      {i > 0 && ', '}
                      <Link to={`/lifts/${id}`} className="underline underline-offset-4 hover:text-ink">
                        {exercises.get(id)?.name}
                      </Link>{' '}
                      {fmt(n)}
                    </span>
                  ))}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
