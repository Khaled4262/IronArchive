import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { repo } from '../data/repo';
import { nameOwner, renamed, roleOf, withRole } from '../domain/exercises';
import { nameKey } from '../domain/names';
import { MUSCLES, type Exercise } from '../domain/types';
import {
  Button,
  Card,
  Choice,
  Confirm,
  cx,
  Empty,
  NumberField,
  Page,
  ROW_LINK,
  SearchField,
  Sheet,
  TextField,
  Toggle,
} from './components';
import { useData } from './data';
import { ExercisePicker } from './ExercisePicker';
import { LOAD_KINDS, muscleName } from './format';
import { Icon } from './icons';
import { useTrained } from './lift';
import { useToast } from './toast';

export default function ExercisesPage() {
  const { library, exercises } = useData();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const trained = useTrained();
  const yearSets = new Map(trained.map((t) => [t.exercise.id, t.yearSets]));
  const order = new Map(trained.map((t, i) => [t.exercise.id, i]));
  const [query, setQuery] = useState('');
  const editing = exercises.get(params.get('edit') ?? '');
  const text = query.trim().toLowerCase();
  const shown = library
    .filter((e) => [e.name, ...e.aliases].some((n) => n.toLowerCase().includes(text)))
    .sort(
      (a, b) =>
        (yearSets.get(b.id) ?? 0) - (yearSets.get(a.id) ?? 0) ||
        (order.get(a.id) ?? Infinity) - (order.get(b.id) ?? Infinity) ||
        0,
    );
  return (
    <Page title="Exercises">
      <div className="flex">
        <SearchField label="Search exercises" value={query} onChange={setQuery} />
      </div>
      {!shown.length && <Empty>No exercise matches. Try fewer letters.</Empty>}
      {(
        [
          ['Trained', shown.filter((e) => yearSets.has(e.id)), 'Sets this year'],
          ['Not used yet', shown.filter((e) => !yearSets.has(e.id)), undefined],
        ] as const
      )
        .filter(([, list]) => list.length)
        .map(([title, list, numbers]) => (
          <Card
            key={title}
            flush
            title={title}
            action={<span className="text-soft">{numbers ?? list.length}</span>}
          >
            <ul className="pb-2 @4xl:grid @4xl:grid-cols-2">
              {list.map((e) => (
                <li key={e.id}>
                  <Link
                    to={`/lifts/${e.id}`}
                    className={cx(ROW_LINK, '@4xl:[li:nth-child(2)>&]:before:hidden')}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{e.name}</span>
                      <span className="block text-sm text-soft">
                        {e.primaryMuscles.map(muscleName).join(', ')}
                      </span>
                    </span>
                    <span className="shrink-0 text-soft">
                      {e.archived ? 'archived' : counted(yearSets.get(e.id))}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        ))}
      {editing && !editing.deletedAt && (
        <ExerciseSheet
          key={editing.id}
          exercise={editing}
          onClose={() => void navigate(`/lifts/${editing.id}`, { replace: true })}
        />
      )}
    </Page>
  );
}

const counted = (n?: number) => n !== undefined && `${n} ${n === 1 ? 'set' : 'sets'}`;

/** A part of the sheet, with its own heading. */
const Part = ({ title, children }: { title: string; children: ReactNode }) => (
  <section className="border-t border-line pt-5">
    <h3 className="mb-3 text-lg font-semibold">{title}</h3>
    {children}
  </section>
);

function ExerciseSheet({ exercise: e, onClose }: { exercise: Exercise; onClose: () => void }) {
  const { library, history } = useData();
  const [name, setName] = useState(e.name);
  const [alias, setAlias] = useState('');
  const [tag, setTag] = useState('');
  const [merging, setMerging] = useState(false);
  const [into, setInto] = useState<Exercise>();
  const toast = useToast();
  const save = (change: Partial<Exercise>) => void repo.patch('exercises', e.id, change);
  const taken = (n: string) => nameOwner(library, n, e.id);
  const used = history.some((s) => s.entries.some((x) => x.exerciseId === e.id));
  const clash = taken(name) ?? (alias ? taken(alias) : undefined);

  const rename = () => {
    save(renamed(e, name));
    toast('Renamed');
  };

  if (merging)
    return (
      <ExercisePicker
        title={`Merge ${e.name} into`}
        onClose={() => setMerging(false)}
        onPick={(x) => {
          setMerging(false);
          if (x.id !== e.id) setInto(x);
        }}
      />
    );
  if (into) {
    return (
      <Confirm
        title="Merge exercises?"
        text={`All sets of ${e.name} move to ${into.name}, and PRs are worked out again. This cannot be undone. Smith, dumbbell, single and double versions are best kept apart.`}
        hold
        action="merge"
        onClose={() => setInto(undefined)}
        onYes={() => {
          void repo.mergeExercises(e.id, into.id).then(() => toast('Merged'));
          onClose();
        }}
      />
    );
  }
  return (
    <Sheet title={e.name} onClose={onClose}>
      <div className="space-y-5">
        <div className="flex items-end gap-2 [&>button]:min-h-12">
          <div className="flex-1">
            <TextField label="Name" value={name} onChange={setName} />
          </div>
          <Button
            disabled={!nameKey(name) || name.trim() === e.name || Boolean(taken(name))}
            onClick={rename}
          >
            Rename
          </Button>
        </div>
        {clash && <p className="text-sm text-bad">{clash.name} already uses this name.</p>}
        <Part title="Other names">
          <ul className="flex flex-wrap gap-2">
            {e.aliases.map((a) => (
              <li key={a}>
                <Button
                  className="min-h-10 px-4"
                  aria-label={`Remove name ${a}`}
                  onClick={() => save({ aliases: e.aliases.filter((x) => x !== a) })}
                >
                  {a}
                  <Icon name="close" size={14} />
                </Button>
              </li>
            ))}
          </ul>
          <div className="mt-3 flex items-end gap-2 [&>button]:min-h-12">
            <div className="flex-1">
              <TextField label="Add a name" value={alias} onChange={setAlias} />
            </div>
            <Button
              disabled={!nameKey(alias) || Boolean(taken(alias))}
              onClick={() => {
                void repo.addAlias(e.id, alias.trim());
                setAlias('');
              }}
            >
              Add
            </Button>
          </div>
        </Part>
        <Part title="Load">
          <div className="space-y-3">
            {used ? (
              <p className="text-sm text-soft">
                Type: {LOAD_KINDS.find(([k]) => k === e.loadKind)?.[1]}. Fixed once the exercise has sets.
              </p>
            ) : (
              <Choice
                label="Load type"
                value={e.loadKind}
                options={LOAD_KINDS}
                onChange={(loadKind) => save({ loadKind })}
                wrap
              />
            )}
            <Choice
              label="Default unit"
              value={e.defaultUnit}
              options={[
                ['lb', 'lb'],
                ['kg', 'kg'],
              ]}
              onChange={(defaultUnit) => save({ defaultUnit, stackMaxWeight: undefined })}
            />
            <div className="grid grid-cols-2 gap-3">
              <NumberField
                label={`Step (${e.defaultUnit})`}
                value={e.loadIncrement}
                onChange={(n) => n && n > 0 && save({ loadIncrement: n })}
              />
              {e.loadKind === 'stack' && (
                <NumberField
                  label={`Full stack (${e.defaultUnit})`}
                  value={e.stackMaxWeight}
                  onChange={(stackMaxWeight) => save({ stackMaxWeight })}
                />
              )}
            </div>
            <Toggle
              label="Logged in both lb and kg"
              hint="Asks about numbers imported with no unit"
              checked={Boolean(e.unitVaries)}
              onChange={(on) => save({ unitVaries: on || undefined })}
            />
          </div>
        </Part>
        {e.variationTags.length > 0 && (
          <Part title="Compare PRs across variations">
            {e.variationTags.map((t) => (
              <Toggle
                key={t}
                label={t}
                hint={e.separateTags?.includes(t) ? 'Has its own PRs' : 'Shares PRs with the rest'}
                checked={!e.separateTags?.includes(t)}
                onChange={(shared) =>
                  save({
                    separateTags: shared
                      ? e.separateTags?.filter((x) => x !== t)
                      : [...(e.separateTags ?? []), t],
                  })
                }
              />
            ))}
          </Part>
        )}
        <div className="flex items-end gap-2 [&>button]:min-h-12">
          <div className="flex-1">
            <TextField label="Add a variation" value={tag} onChange={setTag} />
          </div>
          <Button
            disabled={!/^[a-z0-9][a-z0-9 -]*$/i.test(tag.trim())}
            onClick={() => {
              const t = tag.trim().toLowerCase();
              save({
                variationTags: [...new Set([...e.variationTags, t])],
                separateTags: [...new Set([...(e.separateTags ?? []), t])],
              });
              setTag('');
            }}
          >
            Add
          </Button>
        </div>
        <Part title="Muscles">
          <ul>
            {MUSCLES.map((m) => (
              <li key={m} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-1">
                <span>{muscleName(m)}</span>
                <Choice
                  label={muscleName(m)}
                  value={roleOf(e, m)}
                  options={[
                    ['none', 'No'],
                    ['secondary', 'Assists'],
                    ['primary', 'Main'],
                  ]}
                  onChange={(role) => save(withRole(e, m, role))}
                />
              </li>
            ))}
          </ul>
        </Part>
        <div className="grid grid-cols-2 gap-2">
          <Button onClick={() => save({ archived: !e.archived })}>
            {e.archived ? 'Unarchive' : 'Archive'}
          </Button>
          <Button look="danger" onClick={() => setMerging(true)}>
            Merge into…
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
