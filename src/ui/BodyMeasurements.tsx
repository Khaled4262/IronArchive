import { useState } from 'react';
import { repo } from '../data/repo';
import { formatDate } from '../domain/dates';
import type { Measurement, MeasurementSite } from '../domain/types';
import { fmt, isBodyValue } from '../domain/units';
import { Spark } from './charts';
import {
  Button,
  Card,
  cx,
  Dock,
  INPUT,
  Num,
  NumberField,
  NumberInput,
  Page,
  TextField,
  Toggle,
} from './components';
import { useData } from './data';
import { DateField } from './DateField';
import { EntryList, useDraft } from './EntryList';
import { SITE_NAMES, siteName } from './format';
import { BodySwitch } from './Shell';
import { useToast } from './toast';
import { useOnce } from './useOnce';

/** One thing that is measured. Everything under "other" is told apart by its name. */
interface Part {
  key: string;
  site: MeasurementSite;
  name: string;
  list: Measurement[];
}
interface Draft {
  value?: number;
  flexed: boolean;
  pumped: boolean;
  name: string;
}
const BLANK: Draft = { flexed: true, pumped: false, name: '' };
const ARMS: MeasurementSite[] = ['armL', 'armR'];
const REST: MeasurementSite[] = ['chest', 'waistNavel', 'thighL', 'thighR'];
const NEW = 'new';
const isArm = (site: MeasurementSite) => ARMS.includes(site);
const inches = (n: number) => `${fmt(n, 3)} in`;

export default function BodyMeasurements() {
  const { measurements, today } = useData();
  const [picked, setPicked] = useState<string>();
  const date = picked ?? today;
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const toast = useToast();
  const once = useOnce();

  const part = (site: MeasurementSite): Part => ({
    key: site,
    site,
    name: SITE_NAMES[site],
    list: measurements.filter((m) => m.site === site),
  });
  const others = new Map<string, Part>();
  for (const m of measurements) {
    if (m.site !== 'other') continue;
    const key = `other ${siteName(m).toLowerCase()}`;
    const known = others.get(key) ?? { key, site: 'other', name: siteName(m), list: [] };
    known.list.push(m);
    others.set(key, known);
  }
  const arms = ARMS.map(part);
  const rest = [...REST.map(part), ...others.values()];

  const edit = (key: string, change: Partial<Draft>) =>
    setDrafts((all) => ({ ...all, [key]: { ...BLANK, ...all[key], ...change } }));
  const filled = [...arms, ...rest, { key: NEW, site: 'other' as const, name: '', list: [] }].flatMap((p) => {
    const draft = drafts[p.key];
    const name = p.key === NEW ? draft?.name.trim() : p.name;
    return draft?.value !== undefined ? [{ ...p, draft, name }] : [];
  });
  const ready = filled.length > 0 && filled.every((f) => f.name && isBodyValue(f.draft.value));

  const save = async () => {
    if (!ready) return;
    const ids = await repo.addAll(
      'measurements',
      filled.map(({ site, name, draft }) => ({
        date,
        site,
        valueIn: draft.value,
        ...(isArm(site) && { flexed: draft.flexed, pumped: draft.pumped }),
        ...(site === 'other' && name !== SITE_NAMES.other && { note: name }),
      })),
    );
    setDrafts({});
    toast(
      ids.length === 1 ? 'Measurement saved' : `${ids.length} measurements saved`,
      () => void Promise.all(ids.map((id) => repo.remove('measurements', id))),
    );
  };
  const marked = new Set(measurements.map((m) => m.date));
  const tile = (p: Part) => (
    <Tile key={p.key} part={p} draft={drafts[p.key] ?? BLANK} onEdit={(change) => edit(p.key, change)} />
  );
  return (
    <Page
      title="Body Measurements"
      action={
        <DateField
          compact
          label="Measured on"
          value={date}
          max={today}
          marked={marked}
          onChange={setPicked}
        />
      }
    >
      <BodySwitch />
      <form
        className="space-y-5"
        onSubmit={(e) => {
          e.preventDefault();
          void once(save);
        }}
      >
        <div className="grid gap-5 @2xl:grid-cols-2">{arms.map(tile)}</div>
        <div className="grid grid-cols-2 gap-3 sm:gap-5 @4xl:grid-cols-4">
          {rest.map(tile)}
          <Card
            className={cx(
              'flex flex-col justify-between gap-4 max-sm:p-4 @max-4xl:col-span-2',
              // Takes what is left of the row.
              ['@4xl:col-span-4', '@4xl:col-span-3', '@4xl:col-span-2', ''][rest.length % 4],
            )}
          >
            <h2 className="text-lg font-semibold">Something else</h2>
            <div className="flex flex-wrap items-end gap-3 *:first:min-w-40 *:first:flex-3 *:last:min-w-24 *:last:flex-1">
              <TextField
                label="What you measured"
                placeholder="Neck, calf, forearm"
                value={drafts[NEW]?.name ?? ''}
                onChange={(name) => edit(NEW, { name })}
              />
              <NumberField
                label="Inches"
                value={drafts[NEW]?.value}
                onChange={(value) => edit(NEW, { value })}
              />
            </div>
          </Card>
        </div>
        {/* Enter in any field saves, also while the button is out of the form. */}
        <button type="submit" hidden disabled={!ready} />
      </form>
      {measurements.length > 0 && (
        <EntryList
          title="All measurements"
          entries={measurements.map((m) => ({
            id: m.id,
            date: m.date,
            name: siteName(m),
            value: inches(m.valueIn),
            remarks: [m.flexed && 'flexed', m.pumped && 'pumped', m.site !== 'other' && m.note]
              .filter(Boolean)
              .join(', '),
          }))}
          form={(id) => <EditMeasurement entry={measurements.find((m) => m.id === id)!} />}
          onDelete={(id) => {
            void repo.remove('measurements', id);
            toast('Measurement deleted', () => void repo.restore('measurements', id));
          }}
        />
      )}
      {filled.length > 0 && (
        <Dock label="Not saved yet">
          <div className="flex items-center gap-3">
            <p className="min-w-0 flex-1 truncate pl-3">
              {ready
                ? filled.map((f) => `${f.name} ${fmt(f.draft.value!, 3)}`).join(', ')
                : filled.some((f) => !f.name)
                  ? 'Write what you measured'
                  : 'Enter inches above 0'}
            </p>
            <Button look="quiet" onClick={() => setDrafts({})}>
              Clear
            </Button>
            <Button look="primary" disabled={!ready} onClick={(e) => void once(save, e)}>
              Save {filled.length > 1 && filled.length}
            </Button>
          </div>
        </Dock>
      )}
    </Page>
  );
}

/** The latest size, how it has moved, and a field for the next one. */
function Tile({
  part: { site, name, list },
  draft,
  onEdit,
}: {
  part: Part;
  draft: Draft;
  onEdit: (change: Partial<Draft>) => void;
}) {
  const arm = isArm(site);
  const last = list.at(-1);
  const before = list.at(-2);
  const change = last && before ? last.valueIn - before.valueIn : undefined;
  const flag = (key: 'flexed' | 'pumped', text: string) => (
    <button
      type="button"
      aria-pressed={draft[key]}
      aria-label={`${name}, ${text.toLowerCase()}`}
      className={cx(
        'min-h-12 rounded-full px-4 transition duration-150 active:scale-[0.97]',
        draft[key] ? 'bg-ink font-semibold text-bg' : 'bg-raised text-soft hover:bg-press hover:text-ink',
      )}
      onClick={() => onEdit({ [key]: !draft[key] })}
    >
      {text}
    </button>
  );
  return (
    <Card aria-label={name} className={cx('@container flex flex-col', !arm && 'max-sm:p-4')}>
      <div className="flex items-start justify-between gap-3">
        <h2 className={cx('font-semibold', arm ? 'text-xl' : 'text-lg')}>{name}</h2>
        {arm && list.length > 1 && <Spark values={list.map((m) => m.valueIn)} className="h-14 w-36" />}
      </div>
      {/* As large as the tile allows, so eighths of an inch still fit. */}
      {last && (
        <p className={cx('big mt-2', arm ? 'text-[min(6rem,28cqi)]' : 'text-[min(3.75rem,28cqi)]')}>
          <Num>{inches(last.valueIn)}</Num>
        </p>
      )}
      <p className="mb-5 mt-2 min-h-6 text-sm text-soft">
        {!last
          ? 'Not measured yet'
          : change === undefined
            ? formatDate(last.date)
            : change === 0
              ? `${formatDate(last.date)}, no change`
              : `${formatDate(last.date)}, ${change > 0 ? '+' : '−'}${fmt(Math.abs(change), 3)} since ${formatDate(before!.date)}`}
      </p>
      <div className="mt-auto flex flex-wrap gap-2">
        <div className="relative min-w-24 flex-1">
          <NumberInput
            label={`${name}, new measurement in inches`}
            placeholder="New"
            value={draft.value}
            onChange={(value) => onEdit({ value })}
            className={cx(INPUT, 'rounded-full pr-10')}
          />
          <span
            aria-hidden
            className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-soft"
          >
            in
          </span>
        </div>
        {arm && flag('flexed', 'Flexed')}
        {arm && flag('pumped', 'Pumped')}
      </div>
    </Card>
  );
}

function EditMeasurement({ entry }: { entry: Measurement }) {
  const { today, measurements } = useData();
  const toast = useToast();
  const [name, setName] = useState<string>();
  const change = (values: Partial<Measurement>) => {
    const before = Object.fromEntries(
      Object.keys(values).map((key) => [key, entry[key as keyof Measurement]]),
    );
    void repo.patch('measurements', entry.id, values);
    toast('Measurement changed', () => void repo.patch('measurements', entry.id, before));
  };
  const value = useDraft(
    (n) => isBodyValue(n) && n !== entry.valueIn,
    (valueIn) => change({ valueIn }),
  );
  return (
    <>
      <div className="grid grid-cols-2 gap-3" onBlur={value.commit}>
        <NumberField label="Inches" value={value.draft ?? entry.valueIn} onChange={value.setDraft} />
        <DateField
          label="Date"
          value={entry.date}
          max={today}
          marked={new Set(measurements.map((m) => m.date))}
          onChange={(date) => date !== entry.date && change({ date })}
        />
      </div>
      {isArm(entry.site) && (
        <div className="grid grid-cols-2 gap-x-8">
          <Toggle label="Flexed" checked={Boolean(entry.flexed)} onChange={(flexed) => change({ flexed })} />
          <Toggle label="Pumped" checked={Boolean(entry.pumped)} onChange={(pumped) => change({ pumped })} />
        </div>
      )}
      {entry.site === 'other' && (
        <div
          onBlur={() => {
            if (name?.trim() && name.trim() !== entry.note) change({ note: name.trim() });
            setName(undefined);
          }}
        >
          <TextField label="What you measured" value={name ?? entry.note ?? ''} onChange={setName} />
        </div>
      )}
    </>
  );
}
