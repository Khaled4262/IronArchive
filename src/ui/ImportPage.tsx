import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { repo } from '../data/repo';
import { explicitLoads } from '../domain/bareUnits';
import { withoutCopies } from '../domain/copies';
import { formatDate, monthName } from '../domain/dates';
import { homeOfUndated, planImport, type ImportAction } from '../domain/importPlan';
import { withAlias } from '../domain/names';
import { parseLedger, UNDATED, UNDATED_ID, type LineOverride } from '../domain/parse';
import { collectQuestions, type Answer, type OpenItem, type Question } from '../domain/review';
import type { Exercise } from '../domain/types';
import { AREA, Badge, Button, Card, Choice, cx, Dock, Empty, NumberField, Page, Stat } from './components';
import type { Incoming } from './addSession';
import { CopiesCard } from './CopiesCard';
import { useData } from './data';
import { DateField } from './DateField';
import { groupBy } from './groupBy';
import { Icon } from './icons';
import { LineEditor } from './LineEditor';
import { PlannedRow } from './PlannedRow';
import { QuestionCard } from './Questions';
import { checkText } from './readImport';
import { RestoreBackup } from './RestoreBackup';
import { useToast } from './toast';
import { useOnce } from './useOnce';

/** With more sessions than this, the months of the preview start closed. */
const OPEN_UP_TO = 20;

/** Marks an exercise changed on this screen. Saved, with a real time, only on import. */
const CHANGED = '';
const ACTIONS: [ImportAction, string][] = [
  ['skip', 'Skip'],
  ['merge', 'Add missing sets'],
  ['add', 'Keep both'],
  ['replace', 'Replace'],
];

/** `incoming` is what was pasted, dropped or chosen on another screen. It is read right away. */
export default function ImportPage({ incoming }: { incoming: Incoming }) {
  const data = useData();
  const { read } = incoming;
  const start = 'text' in read ? read.text : '';
  const [text, setText] = useState(start);
  const [source, setSource] = useState(start);
  const [year, setYear] = useState<number>();
  const [changed, setChanged] = useState<Record<string, Exercise>>({});
  const [overrides, setOverrides] = useState<Record<number, LineOverride>>({});
  const [choices, setChoices] = useState<Record<string, ImportAction>>({});
  /** Which copy to keep of a day that stands in the text more than once. */
  const [picks, setPicks] = useState<Record<string, string>>({});
  const [editing, setEditing] = useState<number>();
  const backup = 'backup' in read ? read : undefined;
  const [error, setError] = useState('error' in read ? read.error : '');
  const navigate = useNavigate();
  const toast = useToast();
  const once = useOnce();

  const exercises = useMemo(() => {
    const map = new Map(data.exercises);
    for (const e of Object.values(changed)) map.set(e.id, e);
    return map;
  }, [data.exercises, changed]);
  const known = useMemo(() => explicitLoads(data.history), [data.history]);
  const result = useMemo(
    () =>
      parseLedger(source, {
        exercises: [...exercises.values()].filter((e) => !e.deletedAt),
        defaultYear: year,
        today: data.today,
        overrides,
        knownLoads: known,
      }),
    [source, exercises, year, data.today, overrides, known],
  );
  const copies = useMemo(() => withoutCopies(result.sessions, picks), [result, picks]);
  const plan = useMemo(
    () => planImport({ ...result, sessions: copies.sessions }, data.history, choices),
    [result, copies, data.history, choices],
  );
  const unpicked = copies.groups.some((g) => !picks[g[0].id]);
  const questions = useMemo(
    () =>
      collectQuestions(
        plan.filter((p) => p.action !== 'skip').map((p) => p.session),
        exercises,
      ),
    [plan, exercises],
  );

  const patchLine = (line: number, change: LineOverride) =>
    setOverrides((all) => ({ ...all, [line]: { ...all[line], ...change } }));
  const lines = (q: Question) => [...new Set(q.items.map((i) => result.lineOf[i.set.id]))];

  const answer = (q: Question, a: Answer) => {
    if (a.kind === 'exercise' && q.name) {
      const e = exercises.get(a.exerciseId);
      if (!e) return;
      setChanged((all) => ({
        ...all,
        [e.id]: { ...withAlias(e, q.name!, q.perHandName), updatedAt: CHANGED },
      }));
      // The alias covers every line with this name. Force it where the name itself stays unclear.
      for (const line of lines(q)) patchLine(line, { exerciseId: a.exerciseId });
    } else if (a.kind === 'stack') {
      const e = exercises.get(q.exerciseId);
      if (e)
        setChanged((all) => ({ ...all, [e.id]: { ...e, stackMaxWeight: a.weight, updatedAt: CHANGED } }));
    } else {
      setOverrides((all) => {
        const next = { ...all };
        for (const item of q.items) {
          const line = result.lineOf[item.set.id];
          const own = next[line];
          if (a.kind === 'unit') next[line] = { ...own, unit: a.unit };
          else if (a.kind === 'sets')
            next[line] = {
              ...own,
              asSets: item.flag.suggestSets ?? 1,
              accept: [...(own?.accept ?? []), 'setCount'],
            };
          else next[line] = { ...own, accept: [...(own?.accept ?? []), q.code] };
        }
        return next;
      });
    }
  };

  const adding = plan.filter((p) => p.action !== 'skip');
  const count = adding.reduce(
    (n, p) =>
      n +
      (p.action === 'merge'
        ? (p.correction?.sets ?? p.missingSets)
        : p.session.entries.reduce((k, e) => k + e.sets.length, 0)),
    0,
  );
  const flagged = new Set(questions.flatMap((q) => q.items.map((i) => i.set.id))).size;
  const same = plan.filter((p) => p.existing && !p.conflict && p.action === 'skip').length;

  const save = async () => {
    const saved = await repo.importLedger(plan, result, [...exercises.values()]);
    toast(`Imported ${saved} ${saved === 1 ? 'session' : 'sessions'}`);
    await navigate('/sessions');
  };
  const saved = useMemo(() => new Set(data.history.map((s) => s.date)), [data.history]);
  const conflicts = plan.filter((p) => p.conflict);
  const dated = result.sessions.some((s) => s.id !== UNDATED_ID);
  const loose = dated ? result.undated : [];
  const home = homeOfUndated(result, data.history);
  const preview = () => {
    const next = checkText(text);
    setError('error' in next ? next.error : '');
    if ('error' in next) return;
    setText(next.text);
    setSource(next.text);
    setOverrides({});
    setChoices({});
    setPicks({});
  };
  return (
    <Page title="Import Data" back={{ to: '/settings', name: 'Settings' }}>
      <div className={cx('grid items-start gap-5', result.sessions.length > 0 && '@4xl:grid-cols-[5fr_7fr]')}>
        {!backup && (
          <Card className="space-y-4">
            <label className="block text-sm text-soft">
              {incoming.name ?? 'Your sessions'}
              <textarea
                rows={16}
                value={text}
                onChange={(e) => setText(e.target.value)}
                placeholder={'Dec 19\nBench press 100lb x5'}
                className={cx(AREA, 'mt-1.5 text-base')}
              />
            </label>
            <div className="grid grid-cols-2 items-end gap-3">
              <NumberField
                label="Year for dates without one"
                value={year}
                placeholder="Automatic"
                onChange={(y) => (y === undefined || (y > 1999 && y < 2100)) && setYear(y)}
              />
              <Button
                look={source ? 'plain' : 'primary'}
                className="min-h-12"
                disabled={!text.trim()}
                onClick={() => preview()}
              >
                Preview
              </Button>
            </div>
            {error && (
              <p role="alert" className="text-bad">
                {error} Nothing was changed.
              </p>
            )}
          </Card>
        )}
        <div className="min-w-0 space-y-5 empty:hidden">
          {backup && (
            <RestoreBackup name={incoming.name ?? ''} file={backup} onDone={() => void navigate('/')} />
          )}

          {loose.length > 0 && (
            <Card
              title={
                loose.length === 1
                  ? '1 set has no date above it'
                  : `${loose.length} sets have no date above them`
              }
            >
              <div className="space-y-4">
                <ul>
                  {loose.map((u) => (
                    <li key={u.line}>
                      <code>{u.text}</code>
                    </li>
                  ))}
                </ul>
                {home ? (
                  <p className="text-soft">
                    Already saved with {formatDate(home.date, true)}, so nothing is missing.
                  </p>
                ) : (
                  <DateField
                    label="Which day was this? Left out until you pick one."
                    empty="Pick a day"
                    marked={saved}
                    max={data.today}
                    value={overrides[UNDATED]?.date ?? ''}
                    onChange={(date) => patchLine(UNDATED, { date })}
                  />
                )}
              </div>
            </Card>
          )}
          {source && !result.sessions.length && !result.undated.length && (
            <Empty>No sets found. A session starts with a line like "Dec 19", with its sets below.</Empty>
          )}
          {result.sessions.length > 0 && (
            <>
              <Card>
                <dl className="grid grid-cols-3 gap-3">
                  <Stat
                    label="Sessions"
                    value={adding.length}
                    note={same ? `${same} already here` : undefined}
                  />
                  <Stat label="Sets" value={count} />
                  <Stat label="With a question" value={flagged} />
                </dl>
                {copies.repeats > 0 && (
                  <p className="mt-4 text-soft">
                    {copies.repeats === 1
                      ? '1 session is in the text twice, line by line. It is read once.'
                      : `${copies.repeats} sessions are repeats, line by line. They are left out.`}
                  </p>
                )}
              </Card>

              {result.unresolved.length > 0 && (
                <Card title="Not read as sets">
                  <ul className="divide-y divide-line">
                    {result.unresolved.map((u) => (
                      <li key={u.line} className="flex items-center justify-between gap-2 py-2">
                        <span>
                          <Badge tone="bad">Line {u.line}</Badge> <code>{u.text}</code>
                          <span className="block text-sm text-soft">{u.reason}</span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}

              {copies.groups.length > 0 && (
                <CopiesCard
                  groups={copies.groups}
                  picks={picks}
                  lineOf={result.dateLineOf}
                  exercises={exercises}
                  onPick={(day, copy) => setPicks((all) => ({ ...all, [day]: copy }))}
                />
              )}

              {conflicts.length > 0 && (
                <Card title="Dates that already have a session">
                  {conflicts.length > 1 && (
                    <div className="mb-3 space-y-2">
                      <p className="text-soft">All {conflicts.length} dates at once, or one by one below.</p>
                      <Choice
                        label="What to do with all of them"
                        value={ACTIONS.find(([a]) => conflicts.every((p) => p.action === a))?.[0]}
                        options={ACTIONS}
                        wrap
                        onChange={(a) =>
                          setChoices(Object.fromEntries(conflicts.map((p) => [p.session.id, a])))
                        }
                      />
                    </div>
                  )}
                  <ul className="space-y-4">
                    {conflicts.map((p) => (
                      <li
                        key={p.session.id}
                        className="space-y-3 border-t border-line pt-4 first:border-0 first:pt-0"
                      >
                        <p>
                          <strong>{formatDate(p.session.date, true)}</strong> is saved with different sets.{' '}
                          {p.missingSets} of the pasted sets are not in it.
                        </p>
                        <Choice
                          label={`What to do with ${formatDate(p.session.date)}`}
                          value={p.action}
                          options={ACTIONS}
                          wrap
                          onChange={(a) => setChoices((c) => ({ ...c, [p.session.id]: a }))}
                        />
                      </li>
                    ))}
                  </ul>
                </Card>
              )}

              {questions.length > 0 && (
                <section>
                  <h2 className="px-1 text-lg font-semibold">Questions</h2>
                  <p className="mb-3 px-1 text-sm text-soft">
                    Answer now, or import and answer later in Settings.
                  </p>
                  <ul className="space-y-3">
                    {questions.map((q) => (
                      <QuestionCard
                        key={q.key}
                        question={q}
                        exercises={exercises}
                        onAnswer={(a) => answer(q, a)}
                        onOpen={(item: OpenItem) => setEditing(result.lineOf[item.set.id])}
                      />
                    ))}
                  </ul>
                </section>
              )}

              {plan.length > 0 && (
                <Card title="What was read">
                  {[...groupBy(plan, (p) => p.session.date.slice(0, 7))].map(([month, list]) => (
                    <details
                      key={month}
                      open={plan.length <= OPEN_UP_TO}
                      className="border-t border-line first-of-type:border-0"
                    >
                      <summary className="flex min-h-12 items-center gap-2">
                        <Icon name="right" size={16} className="fold text-soft transition-transform" />
                        <span className="font-semibold">
                          {monthName(Number(month.slice(5)))} {month.slice(0, 4)}
                        </span>
                        <span className="text-soft">
                          {list.length} {list.length === 1 ? 'session' : 'sessions'}
                        </span>
                      </summary>
                      <ul className="space-y-2 pb-3">
                        {list.map((p) => (
                          <PlannedRow
                            key={p.session.id}
                            plan={p}
                            open={plan.length <= 3}
                            exercises={exercises}
                            onDate={(date) => patchLine(result.dateLineOf[p.session.id], { date })}
                            onSet={(set) => setEditing(result.lineOf[set.id])}
                          />
                        ))}
                      </ul>
                    </details>
                  ))}
                </Card>
              )}
              <Dock label="Not saved yet">
                <div className="flex items-center justify-between gap-4">
                  <p className="min-w-0 truncate pl-3 text-soft max-sm:hidden">
                    {adding.length || unpicked ? 'Nothing is saved yet' : 'Everything here is already saved'}
                  </p>
                  <Button
                    look="primary"
                    className="min-h-12 px-7 max-sm:w-full"
                    disabled={unpicked || !adding.length}
                    onClick={(e) => void once(save, e)}
                  >
                    {unpicked
                      ? 'Pick a copy first'
                      : adding.length
                        ? `Import ${adding.length} ${adding.length === 1 ? 'session' : 'sessions'}, ${count} ${count === 1 ? 'set' : 'sets'}`
                        : 'Nothing new to import'}
                  </Button>
                </div>
              </Dock>
            </>
          )}
        </div>
      </div>
      {editing !== undefined && (
        <LineEditor
          key={editing}
          line={editing}
          raw={source.split('\n')[editing - 1]}
          set={result.sessions
            .flatMap((s) => s.entries.flatMap((e) => e.sets))
            .find((s) => result.lineOf[s.id] === editing)}
          exercise={exercises.get(
            result.sessions
              .flatMap((s) => s.entries)
              .find((e) => e.sets.some((s) => result.lineOf[s.id] === editing))?.exerciseId ?? '',
          )}
          onSave={(change) => {
            patchLine(editing, change);
            setEditing(undefined);
          }}
          onExercise={(e) => {
            if (!exercises.has(e.id)) setChanged((all) => ({ ...all, [e.id]: e }));
            patchLine(editing, { exerciseId: e.id });
          }}
          onClose={() => setEditing(undefined)}
        />
      )}
    </Page>
  );
}
