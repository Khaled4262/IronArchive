import { useMemo, useState, type ReactNode } from 'react';
import { newId, repo } from '../data/repo';
import { SLOT_NAMES, slotOf, type Slot } from '../domain/days';
import { likelyLoad, nameOwner, newExercise } from '../domain/exercises';
import { nameKey, tokens } from '../domain/names';
import type { Exercise, LoadKind, Unit } from '../domain/types';
import { Button, Choice, cx, SearchField, Sheet, TextField } from './components';
import { useData } from './data';
import { LOAD_KINDS, muscleName } from './format';
import { useOnce } from './useOnce';

interface Props {
  title?: string;
  onPick: (exercise: Exercise) => void;
  onClose: () => void;
  suggested?: string[];
  initialName?: string;
  /** Shows exercises of this kind first, and gives it to a new one. */
  slot?: Slot;
  exclude?: string;
  children?: ReactNode;
}

export function ExercisePicker({
  title = 'Add exercise',
  onPick,
  onClose,
  suggested = [],
  initialName,
  slot,
  exclude,
  children,
}: Props) {
  const { library, history, exercises } = useData();
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);

  // Recent first: a session today counts far more than one in spring.
  const ranked = useMemo(() => {
    const score = new Map<string, number>();
    history.slice(-30).forEach((s, i) => {
      for (const id of new Set(s.entries.map((e) => e.exerciseId)))
        score.set(id, (score.get(id) ?? 0) + 1 + i);
    });
    return library
      .filter((e) => !e.archived && e.id !== exclude)
      .sort((a, b) => (score.get(b.id) ?? 0) - (score.get(a.id) ?? 0) || a.name.localeCompare(b.name));
  }, [library, history, exclude]);

  const words = tokens(query);
  const typed = query.trim().toLowerCase();
  const matches = ranked.filter((e) => {
    if (!typed) return true;
    const names = [e.name, ...e.aliases];
    if (names.some((n) => n.toLowerCase().includes(typed))) return true;
    const known = names.flatMap(tokens);
    return words.length > 0 && words.every((w) => known.some((k) => k.startsWith(w)));
  });
  const first = suggested.length
    ? suggested.flatMap((id) => exercises.get(id) ?? [])
    : slot
      ? ranked.filter((e) => slotOf(e) === slot)
      : [];
  const shown = typed || !first.length ? matches : [...first, ...matches.filter((e) => !first.includes(e))];

  if (creating) {
    return (
      <NewExercise
        name={query.trim() || (initialName ?? '')}
        slot={slot}
        onClose={() => setCreating(false)}
        onCreated={(e) => onPick(e)}
      />
    );
  }
  return (
    <Sheet title={title} onClose={onClose}>
      {slot && <h3 className="mb-3 text-soft">Swap for another {SLOT_NAMES[slot].toLowerCase()} exercise</h3>}
      <div className="flex">
        <SearchField label="Search by name" value={query} onChange={setQuery} />
      </div>
      <ul
        className={cx('-mx-3 my-3 overflow-y-auto overscroll-contain', children ? 'h-[32dvh]' : 'h-[45dvh]')}
      >
        {shown.map((e) => (
          <li key={e.id}>
            <button
              type="button"
              className="min-h-12 w-full rounded-2xl px-3 py-2 text-left font-medium transition-colors hover:bg-raised focus-visible:-outline-offset-2"
              onClick={() => onPick(e)}
            >
              {e.name}
              <span className="block text-sm font-normal text-soft">
                {[...e.primaryMuscles.map(muscleName)].join(', ')}
              </span>
            </button>
          </li>
        ))}
        {!shown.length && (
          <li className="px-3 py-4 text-soft">No exercise matches. Try fewer letters, or make a new one.</li>
        )}
      </ul>
      <Button className="min-h-12 w-full" onClick={() => setCreating(true)}>
        New exercise{query.trim() && ` "${query.trim()}"`}
      </Button>
      {children && <div className="mt-6 border-t border-line pt-6">{children}</div>}
    </Sheet>
  );
}

function NewExercise({
  name: start,
  slot,
  onClose,
  onCreated,
}: {
  name: string;
  slot?: Slot;
  onClose: () => void;
  onCreated: (e: Exercise) => void;
}) {
  const { library } = useData();
  const once = useOnce();
  const [name, setName] = useState(start);
  const [kind, setKind] = useState<LoadKind>(() => likelyLoad(start));
  const [unit, setUnit] = useState<Unit>('lb');
  const taken = nameOwner(library, name);

  const create = async () => {
    const exercise = newExercise(newId(), new Date().toISOString(), {
      name,
      loadKind: kind,
      defaultUnit: unit,
      slot,
    });
    await repo.add('exercises', exercise);
    onCreated(exercise);
  };
  return (
    <Sheet title="New exercise" onClose={onClose}>
      <div className="space-y-4">
        <TextField
          label="Name"
          value={name}
          onChange={setName}
          hint={taken ? `${taken.name} already uses this name.` : 'Muscles can be set later under Exercises.'}
        />
        <Choice label="Load" value={kind} options={LOAD_KINDS} onChange={setKind} wrap />
        <Choice
          label="Unit"
          value={unit}
          options={[
            ['lb', 'lb'],
            ['kg', 'kg'],
          ]}
          onChange={setUnit}
        />
        <Button
          look="primary"
          className="w-full"
          disabled={!nameKey(name) || Boolean(taken)}
          onClick={(e) => void once(create, e)}
        >
          Create
        </Button>
      </div>
    </Sheet>
  );
}
