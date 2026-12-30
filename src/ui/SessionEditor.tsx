import { useEffect, useRef, useState } from 'react';
import { newId, repo } from '../data/repo';
import { slotOf } from '../domain/days';
import { UNSORTED_ID } from '../domain/library';
import { blankSet, copySet, retarget } from '../domain/sets';
import type { Exercise, ExerciseEntry, Session, SetEntry } from '../domain/types';
import { Button, cx } from './components';
import { useData } from './data';
import { ExercisePicker } from './ExercisePicker';
import { Icon } from './icons';
import { NoteField } from './NoteField';
import { SetPanel } from './SetPanel';
import { setRemarks } from './format';
import { SetNumbers } from './SetLine';
import { useToast } from './toast';

/** For correcting a saved session: its exercises, and a panel for the chosen set. */
export function SessionEditor({ session }: { session: Session }) {
  const { exercises } = useData();
  const [picked, setPicked] = useState<string>();
  const [adding, setAdding] = useState(false);
  const toast = useToast();
  const current = session.entries
    .flatMap((entry) => entry.sets.map((set) => ({ entry, set })))
    .find((x) => x.set.id === picked);

  const add = (exercise: Exercise) => {
    setAdding(false);
    const set = blankSet(exercise, newId(), 0);
    void repo.updateSession(session.id, (s) => {
      s.entries.push({ id: newId(), exerciseId: exercise.id, order: s.entries.length, sets: [set] });
      delete s.isPlaceholder;
    });
    setPicked(set.id);
  };
  const addSet = (entry: ExerciseEntry) => {
    const id = newId();
    void repo.updateSession(session.id, (s) => {
      const e = s.entries.find((x) => x.id === entry.id);
      if (!e) return;
      const base = e.sets.findLast((x) => !x.deletedAt && !x.failed);
      const set = base
        ? copySet(base, id, e.sets.length)
        : blankSet(exercises.get(e.exerciseId), id, e.sets.length);
      // Drops belong to the set they were done on.
      delete set.segments;
      set.setType = 'normal';
      e.sets.push(set);
    });
    setPicked(id);
  };
  const remove = (set: SetEntry) => {
    setPicked(undefined);
    void repo.updateSet(session.id, set.id, { deletedAt: new Date().toISOString() });
    toast('Set deleted', () => void repo.updateSet(session.id, set.id, { deletedAt: undefined }));
  };

  return (
    <>
      <ol className="space-y-3">
        {session.entries.map((entry, i) => (
          <Row
            key={entry.id}
            session={session}
            entry={entry}
            current={picked}
            first={i === 0}
            last={i === session.entries.length - 1}
            onPick={(set) => setPicked(set.id)}
            onAdd={() => addSet(entry)}
          />
        ))}
      </ol>
      <Button onClick={() => setAdding(true)}>
        <Icon name="plus" size={18} />
        Exercise
      </Button>
      {adding && <ExercisePicker onPick={add} onClose={() => setAdding(false)} />}
      {current && (
        <SetPanel
          session={session}
          entry={current.entry}
          set={current.set}
          exercise={exercises.get(current.entry.exerciseId)}
          onDelete={() => remove(current.set)}
          onClose={() => setPicked(undefined)}
        />
      )}
    </>
  );
}

interface RowProps {
  session: Session;
  entry: ExerciseEntry;
  current: string | undefined;
  first: boolean;
  last: boolean;
  onPick: (set: SetEntry) => void;
  onAdd: () => void;
}

function Row({ session, entry, current, first, last, onPick, onAdd }: RowProps) {
  const { exercises } = useData();
  const [changing, setChanging] = useState(false);
  const toast = useToast();
  const ref = useRef<HTMLLIElement>(null);
  const exercise = exercises.get(entry.exerciseId);
  const name = entry.nameText ? `"${entry.nameText}"` : (exercise?.name ?? 'Unknown exercise');
  const active = entry.sets.some((s) => s.id === current);
  useEffect(() => {
    if (active) ref.current?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const edit = (change: (e: ExerciseEntry) => void) =>
    void repo.updateSession(session.id, (s) => {
      const target = s.entries.find((e) => e.id === entry.id);
      if (target) change(target);
    });
  const move = (by: number) =>
    void repo.updateSession(session.id, (s) => {
      const visible = s.entries.filter((e) => !e.deletedAt);
      const other = visible[visible.findIndex((e) => e.id === entry.id) + by];
      if (!other) return;
      const a = s.entries.findIndex((e) => e.id === entry.id);
      const b = s.entries.indexOf(other);
      [s.entries[a], s.entries[b]] = [s.entries[b], s.entries[a]];
      s.entries.forEach((e, i) => (e.order = i));
    });
  const swap = (to: Exercise) => {
    setChanging(false);
    if (to.id === entry.exerciseId) return;
    edit((e) => {
      e.exerciseId = to.id;
      delete e.nameText;
      e.sets.forEach((s) => retarget(s, to));
    });
  };
  const remove = () => {
    setChanging(false);
    edit((e) => void (e.deletedAt = new Date().toISOString()));
    toast('Exercise removed', () => edit((e) => void delete e.deletedAt));
  };

  return (
    <li ref={ref} className="scroll-mb-80 scroll-mt-4 rounded-3xl bg-card p-5 sm:p-6">
      <section aria-label={name}>
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-lg font-semibold">{name}</h2>
          <Button
            look="quiet"
            className="-my-2 -mr-3"
            aria-label={`Change ${name}`}
            onClick={() => setChanging(true)}
          >
            Change
          </Button>
        </div>
        <ul className="mt-3 flex flex-wrap items-start gap-2">
          {entry.sets.map((set, i) => {
            const remarks = setRemarks(set);
            const on = set.id === current;
            return (
              <li key={set.id}>
                <button
                  type="button"
                  aria-current={on ? 'true' : undefined}
                  onClick={() => onPick(set)}
                  className={cx(
                    'min-h-12 rounded-2xl px-4 py-2 text-left text-3xl transition duration-150 active:scale-[0.97]',
                    on ? 'bg-press ring-2 ring-inset ring-accent' : 'bg-raised hover:bg-press',
                  )}
                >
                  <span className="sr-only">Set {i + 1}, </span>
                  <SetNumbers set={set} exercise={exercise} />
                  {remarks && <span className="block text-sm text-soft">{remarks}</span>}
                </button>
              </li>
            );
          })}
          <li>
            <Button look="quiet" className="min-h-13" aria-label={`Add a set of ${name}`} onClick={onAdd}>
              <Icon name="plus" size={18} />
              Set
            </Button>
          </li>
        </ul>
        {entry.notes && <p className="mt-3 whitespace-pre-line text-soft">{entry.notes}</p>}
      </section>
      {changing && (
        <ExercisePicker
          title={name}
          slot={slotOf(exercise)}
          exclude={exercise?.id === UNSORTED_ID ? undefined : exercise?.id}
          onPick={swap}
          onClose={() => setChanging(false)}
        >
          <div className="mb-4 grid grid-cols-3 gap-2">
            <Button className="px-2" disabled={first} onClick={() => move(-1)}>
              Move up
            </Button>
            <Button className="px-2" disabled={last} onClick={() => move(1)}>
              Move down
            </Button>
            <Button className="px-2" look="danger" onClick={remove}>
              Remove
            </Button>
          </div>
          <NoteField
            multiline
            label="Note"
            value={entry.notes}
            onSave={(notes) => edit((e) => void (notes ? (e.notes = notes) : delete e.notes))}
          />
        </ExercisePicker>
      )}
    </li>
  );
}
