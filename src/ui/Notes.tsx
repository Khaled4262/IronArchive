import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { formatDate } from '../domain/dates';
import { failedSets } from '../domain/session';
import { useData } from './data';
import { loadText, setRemarks } from './format';

/** What is worth keeping but counts nowhere, on the same paper as a session. */
export function Notes() {
  const { history, exercises, settings } = useData();
  const days = useMemo(() => failedSets(history), [history]);
  return (
    <section aria-label="Notes" className="paper min-w-0 rounded-2xl">
      <h2>Notes</h2>
      <h3 className="mt-[var(--rule)]">Failed sets</h3>
      {!days.length && <p className="mt-[var(--rule)] text-soft">None so far.</p>}
      {days.map((s) => (
        <div key={s.id} className="mt-[var(--rule)]">
          <h4>
            <Link to={`/sessions/${s.id}`} className="underline-offset-4 hover:underline">
              {formatDate(s.date, true)}
            </Link>
          </h4>
          <ul>
            {s.entries.map((e) => (
              <li
                key={e.id}
                className="grid grid-cols-[1.25rem_1fr] gap-x-1 @3xl:grid-cols-[1.25rem_15rem_1fr]"
              >
                <span aria-hidden>-</span>
                <span>{e.nameText ? `"${e.nameText}"` : exercises.get(e.exerciseId)?.name}</span>
                <ul className="flex min-w-0 flex-wrap gap-x-7 @max-3xl:col-start-2">
                  {e.sets.map((set) => {
                    const remarks = setRemarks(set);
                    return (
                      <li key={set.id}>
                        <span className="whitespace-nowrap">
                          {loadText(set, exercises.get(e.exerciseId), settings.displayUnit)}
                        </span>
                        {remarks && <span className="ml-2 text-soft">{remarks}</span>}
                      </li>
                    );
                  })}
                </ul>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </section>
  );
}
