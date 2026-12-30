import { ALL_COPIES } from '../domain/copies';
import { formatDate } from '../domain/dates';
import type { Exercise, Session } from '../domain/types';
import { Card, Choice } from './components';
import { ownSets } from './copyText';
import { useData } from './data';

interface CopiesCardProps {
  /** The copies of each day, as they follow each other in the text. */
  groups: Session[][];
  /** The copy to keep, by the id of the first one. */
  picks: Record<string, string>;
  /** The line each session starts on. */
  lineOf: Record<string, number>;
  exercises: Map<string, Exercise>;
  onPick: (day: string, copy: string) => void;
}

/** Asks which copy to keep of a day that stands in the text more than once, not quite the same. */
export function CopiesCard({ groups, picks, lineOf, exercises, onPick }: CopiesCardProps) {
  const { settings } = useData();
  const own = (copy: Session, group: Session[]) => {
    const others = group.filter((s) => s !== copy);
    const only = ownSets(copy, others, exercises, settings.displayUnit);
    return only.length ? `Only here: ${only.join('; ')}` : 'No sets of its own';
  };
  return (
    <Card title="In the text more than once">
      <ul className="space-y-4">
        {groups.map((group) => {
          const day = formatDate(group[0].date, true);
          const names = group.map((_, i) => `Copy ${i + 1}`);
          return (
            <li key={group[0].id} className="space-y-3 border-t border-line pt-4 first:border-0 first:pt-0">
              <p>
                <strong>{day}</strong> is in there {group.length === 2 ? 'twice' : `${group.length} times`},
                with a difference. Which one do you want to keep?
              </p>
              <ul className="space-y-1 text-soft">
                {group.map((s, i) => (
                  <li key={s.id}>
                    {names[i]}, from line {lineOf[s.id]}. {own(s, group)}
                  </li>
                ))}
              </ul>
              <Choice
                label={`Which copy of ${day} to keep`}
                value={picks[group[0].id]}
                options={[
                  ...group.map((s, i) => [s.id, names[i]] as const),
                  [ALL_COPIES, group.length === 2 ? 'Both' : 'All'] as const,
                ]}
                wrap
                onChange={(copy) => onPick(group[0].id, copy)}
              />
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
