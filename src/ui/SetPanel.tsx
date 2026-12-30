import { useEffect, useRef, useState, type FormEvent } from 'react';
import { repo } from '../data/repo';
import { COMMON_TAGS } from '../domain/names';
import { clearFlags, editSet } from '../domain/review';
import type { Exercise, ExerciseEntry, Session, SetEntry } from '../domain/types';
import { Button, Choice, cx, Dock, Stepper, TextField } from './components';
import { weightText } from './format';
import { NoteField } from './NoteField';

interface Props {
  session: Session;
  entry: ExerciseEntry;
  set: SetEntry;
  exercise: Exercise | undefined;
  onDelete: () => void;
  onClose: () => void;
}

/** At the bottom of the screen while a set is chosen. Every change is stored at once. */
export function SetPanel({ session, entry, set, exercise, onDelete, onClose }: Props) {
  const [drop, setDrop] = useState<{ setId: string; index: number }>();
  const [more, setMore] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const kind = exercise?.loadKind ?? 'external';
  const unit = set.unit ?? exercise?.defaultUnit ?? 'lb';
  const step = unit === exercise?.defaultUnit ? exercise.loadIncrement : unit === 'kg' ? 2.5 : 5;
  const segments = set.segments ?? [];
  const onDrop = drop?.setId === set.id && segments[drop.index] ? drop.index : undefined;

  // The numbers of the chosen set are what was asked for.
  useEffect(() => {
    if (matchMedia('(hover: hover)').matches) form.current?.querySelector<HTMLInputElement>('input')?.focus();
  }, [set.id]);

  const change = (values: Partial<SetEntry>) =>
    void repo.updateSet(session.id, set.id, (s) => editSet(s, values, exercise));
  const withUnit = (values: Partial<SetEntry>) => change(set.unit ? values : { ...values, unit });
  const setReps = (reps: number | undefined) => {
    if (reps === 0) change({ reps, failed: true, setType: 'failedAttempt' });
    else if (set.failed) change({ reps, failed: false, setType: segments.length ? 'drop' : 'normal' });
    else change({ reps });
  };
  const patchDrop = (values: Partial<(typeof segments)[number]>) =>
    change({ segments: segments.map((p, i) => (i === onDrop ? { ...p, ...values } : p)) });
  const removeDrop = () => {
    const left = segments.filter((_, i) => i !== onDrop);
    setDrop(undefined);
    change(left.length ? { segments: left } : { segments: undefined, setType: 'normal' });
  };

  const unitButton = (
    <button
      type="button"
      className="-my-1 min-h-7 rounded-full bg-raised px-3 font-semibold text-ink transition active:scale-95"
      aria-label={`${unit}, change to ${unit === 'lb' ? 'kg' : 'lb'}`}
      onClick={() => change({ unit: unit === 'lb' ? 'kg' : 'lb' })}
    >
      {unit}
    </button>
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    onClose();
  };
  const number = entry.sets.findIndex((s) => s.id === set.id) + 1;

  return (
    <Dock label="Edit set">
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- Escape closes it */}
      <form
        ref={form}
        aria-label="Current set"
        onSubmit={submit}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
        className="space-y-4 p-1 sm:p-2"
      >
        <p className="flex items-baseline justify-between gap-3">
          <span className="truncate text-xl font-semibold">{entry.nameText ?? exercise?.name}</span>
          <span className="shrink-0 text-soft">
            Set {number} of {entry.sets.length}
          </span>
        </p>
        <div className="min-w-0">
          {segments.length > 0 && (
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <Choice
                wrap
                label="Part of the drop set"
                value={String(onDrop ?? 'first')}
                onChange={(i) => setDrop(i === 'first' ? undefined : { setId: set.id, index: Number(i) })}
                options={[
                  [
                    'first',
                    `${weightText(set.load ?? set.addedLoad ?? 0, unit, 'asLogged')} × ${set.reps ?? '–'}`,
                  ],
                  ...segments.map(
                    (p, i) =>
                      [
                        String(i),
                        `Drop ${weightText(p.load, p.unit, 'asLogged')} × ${p.reps ?? '–'}`,
                      ] as const,
                  ),
                ]}
              />
              {onDrop !== undefined && (
                <Button look="danger" aria-label="Remove drop" onClick={removeDrop}>
                  Remove
                </Button>
              )}
            </div>
          )}
          <div key={`${set.id} ${onDrop}`} className="grid grid-cols-2 gap-3 sm:gap-6">
            {onDrop !== undefined ? (
              <>
                <Stepper
                  label="Drop weight"
                  value={segments[onDrop].load}
                  step={step}
                  min={0}
                  suffix={segments[onDrop].unit}
                  onChange={(load) => patchDrop({ load: load ?? 0 })}
                />
                <Stepper
                  label="Reps"
                  value={segments[onDrop].reps}
                  step={1}
                  min={0}
                  onChange={(reps) => patchDrop({ reps })}
                />
              </>
            ) : (
              <>
                {kind === 'bodyweightPlus' ? (
                  <Stepper
                    label="Added"
                    value={set.addedLoad}
                    step={step}
                    suffix={unitButton}
                    onChange={(addedLoad) => withUnit({ addedLoad: addedLoad || undefined })}
                  />
                ) : kind === 'distance' ? (
                  <Stepper
                    label="Total weight"
                    value={set.totalLoad}
                    step={step}
                    min={0}
                    suffix={unitButton}
                    onChange={(totalLoad) => withUnit({ totalLoad })}
                  />
                ) : (
                  <Stepper
                    label={kind === 'perHand' ? 'Each hand' : 'Weight'}
                    value={set.load}
                    step={step}
                    min={0}
                    suffix={unitButton}
                    onChange={(load) => withUnit({ load, loadIsFullStack: undefined })}
                  />
                )}
                {kind === 'distance' ? (
                  <Stepper
                    label="Metres"
                    value={set.distanceM}
                    step={1}
                    min={0}
                    onChange={(distanceM) => change({ distanceM })}
                  />
                ) : (
                  <Stepper
                    label={set.failed ? 'Reps (failed)' : set.repsLeft === undefined ? 'Reps' : 'Right reps'}
                    value={set.reps}
                    step={1}
                    min={0}
                    onChange={setReps}
                  />
                )}
                {set.extraLoad !== undefined && (
                  <Stepper
                    label={`Extra plates, ${unit}`}
                    value={set.extraLoad}
                    step={5}
                    min={0}
                    onChange={(extraLoad) => change({ extraLoad: extraLoad ?? 0 })}
                  />
                )}
                {set.repsLeft !== undefined && (
                  <Stepper
                    label="Left reps"
                    value={set.repsLeft}
                    step={1}
                    min={0}
                    onChange={(repsLeft) => change({ repsLeft: repsLeft ?? 0 })}
                  />
                )}
              </>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button aria-expanded={more} onClick={() => setMore(!more)}>
            Note
          </Button>
          <Button look="danger" className="ml-auto" onClick={onDelete}>
            Delete set
          </Button>
          <Button type="submit" look="primary" className="px-8 max-sm:w-full">
            Done
          </Button>
        </div>
        {more && <SetMore session={session} set={set} exercise={exercise} change={change} />}
      </form>
    </Dock>
  );
}

function SetMore({
  session,
  set,
  exercise,
  change,
}: {
  session: Session;
  set: SetEntry;
  exercise: Exercise | undefined;
  change: (values: Partial<SetEntry>) => void;
}) {
  const [tag, setTag] = useState('');
  const choices = [...new Set([...(exercise?.variationTags ?? []), ...set.tags])];
  const toggle = (t: string) =>
    change({ tags: set.tags.includes(t) ? set.tags.filter((x) => x !== t) : [...set.tags, t].sort() });
  const add = () => {
    const clean = tag
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9 -]/g, '');
    const known = COMMON_TAGS.find((t) => t.pattern.test(clean))?.tag ?? clean;
    if (known && !set.tags.includes(known)) toggle(known);
    setTag('');
  };
  return (
    <div className="space-y-4 border-t border-line pt-4">
      {set.review?.map((f) => (
        <div key={f.code} className="flex items-center justify-between gap-3">
          <p>{f.message}</p>
          {f.code !== 'exercise' && (
            <Button onClick={() => void repo.updateSet(session.id, set.id, (s) => clearFlags(s, [f.code]))}>
              Correct
            </Button>
          )}
        </div>
      ))}
      <div className="grid gap-4 lg:grid-cols-2">
        <NoteField
          key={set.id}
          label="Note on this set"
          value={set.note}
          onSave={(note) => change({ note })}
        />
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <TextField label="Grip or handle" value={tag} onChange={setTag} />
          </div>
          <Button className="min-h-12" disabled={!tag.trim()} onClick={add}>
            Add
          </Button>
        </div>
      </div>
      {choices.length > 0 && (
        <div role="group" aria-label="Grip or handle used" className="flex flex-wrap gap-2">
          {choices.map((t) => {
            const on = set.tags.includes(t);
            return (
              <button
                key={t}
                type="button"
                aria-pressed={on}
                onClick={() => toggle(t)}
                className={cx(
                  'min-h-10 rounded-full px-4 transition duration-150 active:scale-[0.97]',
                  on ? 'bg-ink font-semibold text-bg' : 'bg-raised text-soft hover:bg-press hover:text-ink',
                )}
              >
                {t}
              </button>
            );
          })}
        </div>
      )}
      {set.rawText && <p className="text-soft">Written as: {set.rawText}</p>}
    </div>
  );
}
