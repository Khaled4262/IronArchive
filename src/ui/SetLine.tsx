import type { Exercise, SetEntry } from '../domain/types';
import { cx, Num } from './components';
import { useData } from './data';
import { setRemarks, setText } from './format';

/**
 * The numbers of one set. A PR is orange, with a mark. So is the heaviest set of an exercise (`best`), also if it was
 * the first one or as heavy as one before, which findPrs does not count as a new PR.
 */
export function SetNumbers({
  set,
  exercise,
  best,
}: {
  set: SetEntry;
  exercise: Exercise | undefined;
  best?: boolean;
}) {
  const { settings, prSets } = useData();
  const isPr = best || prSets.has(set.id);
  return (
    <span className={cx('big whitespace-nowrap', isPr && 'text-accent')}>
      <Num>{setText(set, exercise, settings.displayUnit)}</Num>
      {isPr && (
        <span title="PR" className="ml-1 align-super text-[0.5em]">
          <span aria-hidden>▲</span>
          <span className="sr-only">PR</span>
        </span>
      )}
    </span>
  );
}

/** Sets next to each other, the way they stand in a notebook. */
export function SetLine({ sets, exercise }: { sets: SetEntry[]; exercise: Exercise | undefined }) {
  return (
    <ul className="mt-1 flex flex-wrap gap-x-8 gap-y-1 text-3xl">
      {sets.map((s) => {
        const remarks = setRemarks(s);
        return (
          <li key={s.id}>
            <SetNumbers set={s} exercise={exercise} />
            {remarks && <span className="block text-sm text-soft">{remarks}</span>}
          </li>
        );
      })}
    </ul>
  );
}
