import { formatDate } from '../domain/dates';
import type { PlannedSession } from '../domain/importPlan';
import type { Exercise, SetEntry } from '../domain/types';
import { Badge } from './components';
import { useData } from './data';
import { DateField } from './DateField';
import { setText } from './format';
import { Icon } from './icons';

interface PlannedRowProps {
  plan: PlannedSession;
  open: boolean;
  exercises: Map<string, Exercise>;
  onDate: (date: string) => void;
  onSet: (set: SetEntry) => void;
}

/** One session of the preview, with the sets that were read. */
export function PlannedRow({ plan: p, open, exercises, onDate, onSet }: PlannedRowProps) {
  const { today, settings } = useData();

  const sets = p.session.entries.flatMap((e) => e.sets);
  const toCheck = sets.filter((s) => s.review).length;
  const future = p.session.date > today;
  return (
    <li className="border-t border-line first:border-0">
      <details open={open}>
        <summary className="flex min-h-12 flex-wrap items-center gap-2 py-2">
          <span className="font-semibold">{formatDate(p.session.date, true)}</span>
          <span className="text-sm text-soft">
            {sets.length ? `${sets.length} ${sets.length === 1 ? 'set' : 'sets'}` : 'Placeholder'}
          </span>
          <span className="ml-auto flex gap-1">
            {future && <Badge tone="warn">Future date</Badge>}
            {p.action === 'skip' ? (
              <Badge tone="soft">{p.conflict ? 'Skipped' : 'Already here'}</Badge>
            ) : toCheck ? (
              <Badge tone="warn">{toCheck} to check</Badge>
            ) : (
              <Badge>{p.correction ? 'Corrected' : 'Read'}</Badge>
            )}
          </span>
        </summary>
        <div className="pb-3">
          <DateField label="Date" value={p.session.date} onChange={onDate} />
          {[p.session.title, p.session.notes].filter(Boolean).map((t) => (
            <p key={t} className="mt-2 text-sm text-soft">
              Note: {t}
            </p>
          ))}
          {p.session.entries.map((e) => (
            <div key={e.id} className="mt-3">
              <h3 className="font-semibold">
                {e.nameText ? `"${e.nameText}"` : exercises.get(e.exerciseId)?.name}
              </h3>
              <ul>
                {e.sets.map((s) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => onSet(s)}
                      className="-mx-2 flex min-h-11 w-[calc(100%+1rem)] items-center gap-3 rounded-xl px-2 text-left hover:bg-press"
                    >
                      <SetStatus set={s} />
                      <span>
                        {setText(s, exercises.get(e.exerciseId), settings.displayUnit)}
                        {s.tags.length > 0 && <span className="text-soft"> ({s.tags.join(', ')})</span>}
                        <span className="block text-sm text-soft">{s.rawText}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </details>
    </li>
  );
}

function SetStatus({ set }: { set: SetEntry }) {
  if (set.review) return <Badge tone="warn">Check</Badge>;
  if (set.incomplete) return <Badge tone="warn">Incomplete</Badge>;
  return <Icon name="check" size={16} className="text-soft" />;
}
