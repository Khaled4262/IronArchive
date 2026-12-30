import { repo } from '../data/repo';
import { average7, latestWeight, weeklyChange } from '../domain/bodyweight';
import { formatDate } from '../domain/dates';
import type { BodyweightEntry } from '../domain/types';
import { fromLb, isBodyValue, toLb } from '../domain/units';
import { LineGraph } from './charts';
import { Card, cx, Empty, Num, NumberField, Page, Stat, Toggle } from './components';
import { useData } from './data';
import { DateField } from './DateField';
import { EntryList, useDraft } from './EntryList';
import { bodyUnit, lbText, round1 } from './format';
import { BodySwitch } from './Shell';
import { useToast } from './toast';
import { useMarked } from './WeighIn';

export default function BodyWeights() {
  const { weighIns, settings, today } = useData();
  const unit = bodyUnit(settings);
  const toast = useToast();
  const last = latestWeight(weighIns);
  const average = average7(weighIns, today);
  const change = weeklyChange(weighIns, today);
  const first = weighIns[0];
  const sinceFirst = last && first && first !== last ? last.weightLb - first.weightLb : undefined;
  const signed = (lb: number) => `${lb > 0 ? '+' : lb < 0 ? '−' : ''}${lbText(Math.abs(lb), unit)}`;
  return (
    <Page title="Body Weights" action={<UnitButton />}>
      <BodySwitch />
      <div className="grid gap-5 @4xl:grid-cols-[7fr_5fr] @4xl:items-start">
        <Card className="space-y-6 sm:p-8">
          {last ? (
            <p>
              <span className="big block text-8xl sm:text-[10rem]">
                <Num>{lbText(last.weightLb, unit)}</Num>
              </span>
              <span className="mt-3 block text-soft">{formatDate(last.date, true)}</span>
            </p>
          ) : (
            <Empty>No weigh-ins yet. Add one on Home.</Empty>
          )}
          <dl className="flex flex-wrap gap-x-12 gap-y-5 empty:hidden">
            {average !== undefined && <Stat label="7-day average" value={lbText(average, unit)} />}
            {change !== undefined && <Stat label="Weekly change" value={signed(change)} />}
            {sinceFirst !== undefined && (
              <Stat label={`Since ${formatDate(first.date)}`} value={signed(sinceFirst)} />
            )}
          </dl>
          {weighIns.length > 1 && (
            <LineGraph
              title="Bodyweight"
              unit={unit}
              points={weighIns.map((w) => ({
                date: w.date,
                value: fromLb(w.weightLb, unit),
                note: w.fasted ? '' : 'not fasted',
              }))}
            />
          )}
        </Card>
        <div className="min-w-0 space-y-5">
          {weighIns.length > 0 && (
            <EntryList
              title="All weigh-ins"
              entries={weighIns.map((w) => ({
                id: w.id,
                date: w.date,
                value: lbText(w.weightLb, unit),
                remarks: w.fasted ? undefined : 'not fasted',
              }))}
              form={(id) => <EditWeighIn entry={weighIns.find((w) => w.id === id)!} />}
              onDelete={(id) => {
                void repo.remove('bodyweight', id);
                toast('Weigh-in deleted', () => void repo.restore('bodyweight', id));
              }}
            />
          )}
        </div>
      </div>
    </Page>
  );
}

function EditWeighIn({ entry }: { entry: BodyweightEntry }) {
  const { settings, today } = useData();
  const unit = bodyUnit(settings);
  const shown = round1(fromLb(entry.weightLb, unit));
  const marked = useMarked();
  const toast = useToast();
  const change = (values: Partial<BodyweightEntry>) => {
    const before = Object.fromEntries(Object.entries(entry).filter(([key]) => key in values));
    void repo.patch('bodyweight', entry.id, values);
    toast('Weigh-in changed', () => void repo.patch('bodyweight', entry.id, before));
  };
  const weight = useDraft(
    (n) => isBodyValue(toLb(n, unit)) && n !== shown,
    (n) => change({ weightLb: toLb(n, unit) }),
  );
  return (
    <>
      <div className="grid grid-cols-2 gap-3" onBlur={weight.commit}>
        <NumberField label={`Weight, ${unit}`} value={weight.draft ?? shown} onChange={weight.setDraft} />
        <DateField
          label="Date"
          value={entry.date}
          max={today}
          marked={marked}
          onChange={(date) => date !== entry.date && change({ date })}
        />
      </div>
      <Toggle label="Fasted" checked={entry.fasted} onChange={(fasted) => change({ fasted })} />
    </>
  );
}

/** One button for every weight on this page. Lifts keep their own units. */
function UnitButton() {
  const { settings } = useData();
  const unit = bodyUnit(settings);
  const other = unit === 'kg' ? 'lb' : 'kg';
  return (
    <button
      type="button"
      className="flex rounded-full bg-raised p-1 transition duration-150 active:scale-[0.97]"
      onClick={() => void repo.saveSettings({ bodyweightUnit: other })}
    >
      <span className="sr-only">Switch to {other}</span>
      {(['lb', 'kg'] as const).map((u) => (
        <span
          key={u}
          aria-hidden
          className={cx(
            'flex h-10 w-14 items-center justify-center rounded-full',
            u === unit ? 'bg-ink font-semibold text-bg' : 'text-soft',
          )}
        >
          {u}
        </span>
      ))}
    </button>
  );
}
