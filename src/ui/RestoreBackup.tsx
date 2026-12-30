import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo, useState } from 'react';
import { repo } from '../data/repo';
import { LISTS, leavesAlone, type BackupFile, type ListName } from '../domain/backup';
import type { Keep } from '../domain/twins';
import { Button, Card, Confirm } from './components';
import { useData } from './data';
import { EXPORT, exportData } from './exportData';
import { useToast } from './toast';
import { TwinsCard } from './TwinsCard';

const NAMES: Record<ListName, string> = {
  exercises: 'Exercises',
  sessions: 'Sessions',
  bodyweight: 'Weigh-ins',
  lockedDays: 'Day records',
  measurements: 'Measurements',
  pain: 'Pain entries',
  goals: 'Goals',
  templates: 'Templates',
  edits: 'Edit history',
};
const live = (rows: object[]) => rows.filter((r) => !('deletedAt' in r) || !r.deletedAt).length;

/** What a chosen backup file holds, and the two ways to bring it in. */
export function RestoreBackup({
  name,
  file,
  onDone,
}: {
  name: string;
  file: BackupFile;
  onDone: () => void;
}) {
  const { backup, skipped, missing } = file;
  const { today, exercises } = useData();
  /** What to keep of the days that are here too, by the id in the file. */
  const [picks, setPicks] = useState<Record<string, Keep>>({});
  const plan = useLiveQuery(() => repo.previewMerge(backup, picks), [backup, picks]);
  const library = useMemo(
    () => new Map([...backup.exercises.map((e) => [e.id, e] as const), ...exercises]),
    [backup, exercises],
  );
  const asking = plan && Object.values(plan.differing).some((list) => list.length > 0);
  const staying = LISTS.filter((list) => plan?.[list].here && leavesAlone(backup, list));
  const savedAt = new Date(backup.exportedAt);
  const [replacing, setReplacing] = useState(false);
  const [failed, setFailed] = useState(false);
  const toast = useToast();

  const restore = async (mode: 'replace' | 'merge') => {
    setReplacing(false);
    setFailed(false);
    try {
      await repo.restoreBackup(file, mode, picks);
    } catch {
      setFailed(true);
      return;
    }
    onDone();
    toast(mode === 'replace' ? 'Data replaced' : 'Data merged');
  };
  return (
    <>
      <Card title="Backup file">
        <>
          <table className="w-full text-left">
            <caption className="mb-2 text-left text-sm text-soft">
              <span className="block truncate">{name}</span>
              {!Number.isNaN(savedAt.getTime()) &&
                `Saved ${savedAt.toLocaleString('en-CA', { dateStyle: 'medium', timeStyle: 'short' })}`}
            </caption>
            <thead className="text-sm text-soft">
              <tr>
                <th className="font-normal">In the file</th>
                <th className="text-right font-normal">Total</th>
                <th className="text-right font-normal">New</th>
                <th className="text-right font-normal">Newer</th>
              </tr>
            </thead>
            <tbody>
              {LISTS.filter((list) => backup[list].length > 0).map((list) => (
                <tr key={list}>
                  <th className="py-1.5 font-normal">{NAMES[list]}</th>
                  <td className="text-right">{live(backup[list])}</td>
                  <td className="text-right">{plan?.[list].added}</td>
                  <td className="text-right">{plan?.[list].updated}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {skipped > 0 && (
            <p className="mt-2 text-bad">
              {skipped} weigh-ins or measurements have an impossible date or value and are left out.
            </p>
          )}
          {staying.length > 0 && (
            <p className="mt-2">
              The file has no {staying.map((list) => NAMES[list].toLowerCase()).join(' or ')}, so the ones
              here stay as they are.
            </p>
          )}
          {plan && plan.repeats > 0 && (
            <p className="mt-2">
              {plan.repeats === 1
                ? '1 record of the file is already here, saved another time. It is read once.'
                : `${plan.repeats} records of the file are already here, saved another time. They are read once.`}
            </p>
          )}
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Button disabled={missing.length > 0} onClick={() => setReplacing(true)}>
              Replace
            </Button>
            <Button look="primary" disabled={!plan || plan.unpicked} onClick={() => void restore('merge')}>
              {plan?.unpicked ? 'Pick first' : 'Merge'}
            </Button>
          </div>
          <p className="mt-2 text-sm text-soft">
            Merge keeps what is here and adds new or newer records.{' '}
            {missing.length
              ? `Replace is off, because this file is not a full export. It has no ${missing
                  .map((part) => (part === 'settings' ? 'settings' : NAMES[part].toLowerCase()))
                  .join(', ')}.`
              : 'Replace removes what is here first.'}
          </p>
          {failed && (
            <p role="alert" className="mt-3 text-bad">
              The file could not be saved. Nothing was changed.
            </p>
          )}
        </>
        {replacing && (
          <Confirm
            hold
            title="Replace all data?"
            text="Everything listed here is removed, with your settings. Only what is in the file is kept. This cannot be undone without an export."
            action="replace"
            onYes={() => void restore('replace')}
            onClose={() => setReplacing(false)}
          >
            <ul aria-label="Removed" className="mb-4">
              {LISTS.filter((list) => plan?.[list].here && !staying.includes(list)).map((list) => (
                <li key={list} className="flex justify-between border-t border-line py-2 first:border-0">
                  {NAMES[list]}
                  <span className="font-semibold">{plan?.[list].here}</span>
                </li>
              ))}
            </ul>
            <Button className="mb-6 w-full" onClick={() => void exportData(today)}>
              {EXPORT} first
            </Button>
          </Confirm>
        )}
      </Card>
      {asking && <TwinsCard differing={plan.differing} picks={picks} exercises={library} onPick={setPicks} />}
    </>
  );
}
