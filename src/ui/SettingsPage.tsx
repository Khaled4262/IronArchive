import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { repo } from '../data/repo';
import { collectQuestions } from '../domain/review';
import { useAddSession } from './addSession';
import { AREA, Button, Card, Choice, Confirm, cx, Page, ROW_LINK } from './components';
import { useData } from './data';
import { EXPORT, exportData } from './exportData';
import { FileDrop } from './FileDrop';
import { Icon } from './icons';
import { Notes } from './Notes';
import { Select } from './Select';
import { useToast } from './toast';

export default function SettingsPage() {
  const { history, weighIns, measurements } = useData();
  const [deleting, setDeleting] = useState(false);
  const toast = useToast();
  return (
    <Page title="Settings">
      <YourData />
      <Notes />
      <div className="grid items-start gap-5 @4xl:grid-cols-2">
        <Display />
        <Card title="On this device">
          <div className="space-y-3">
            <p>
              {history.length} sessions, {weighIns.length} weigh-ins and {measurements.length} measurements,
              stored in this browser and nowhere else.
            </p>
            <p className="text-soft">
              There is no account, tracking or server, and the app works offline. Clearing this site in the
              browser deletes everything, so keep an exported file.
            </p>
            <details>
              <summary className="flex min-h-11 items-center gap-1 text-soft hover:text-ink">
                <Icon name="right" size={16} className="fold transition-transform" />
                Open source licenses
              </summary>
              <p className="pb-3 text-soft">
                MIT: React, React Router, Nano ID, Tailwind CSS and Workbox. Apache 2.0: Dexie. SIL Open Font
                License 1.1: Barlow, by the Barlow Project Authors, and Patrick Hand, by Patrick Wagesreiter.
              </p>
            </details>
            <Button look="danger" onClick={() => setDeleting(true)}>
              Delete all data
            </Button>
          </div>
        </Card>
      </div>
      {deleting && (
        <Confirm
          hold
          title="Delete all data?"
          text={`${history.length} sessions, all weigh-ins, measurements and settings are removed from this browser. Files you exported are kept. This cannot be undone without one.`}
          action="delete everything"
          onYes={() => {
            void repo.deleteEverything().then(() => toast('All data deleted'));
            setDeleting(false);
          }}
          onClose={() => setDeleting(false)}
        />
      )}
    </Page>
  );
}

function YourData() {
  const { history, exercises, today } = useData();
  const [text, setText] = useState('');
  const addSession = useAddSession();
  const unclear = useMemo(() => collectQuestions(history, exercises).length, [history, exercises]);
  return (
    <Card title="Your data">
      <div className="grid gap-x-10 gap-y-8 @4xl:grid-cols-2">
        <section>
          <h3 className="mb-1 font-semibold">Import Data</h3>
          <p className="mb-4 text-soft">
            One session, a month or a whole year. Start each session with its date. You see what was read
            before anything is saved.
          </p>
          <FileDrop onFile={(file) => addSession({ file })} />
          {unclear > 0 && (
            <Link to="/questions" className={cx(ROW_LINK, 'mt-3 rounded-2xl bg-raised hover:bg-press')}>
              <span className="flex-1">Answer unclear ledger lines</span>
              <span className="big text-3xl">{unclear}</span>
              <Icon name="right" size={16} className="text-soft" />
            </Link>
          )}
          <h3 className="mb-1 mt-8 font-semibold">Export history</h3>
          <p className="mb-4 text-soft">
            One .md file you can read, with everything: the whole lifting ledger, weigh-ins, body
            measurements, exercises and settings. Choose it above to bring it all back.
          </p>
          <Button className="min-h-12" onClick={() => void exportData(today)}>
            <Icon name="export" size={18} />
            {EXPORT}
          </Button>
        </section>
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            addSession({ text });
          }}
        >
          <label className="flex flex-1 flex-col text-sm text-soft">
            Or paste your sessions, as you write them
            <textarea
              rows={10}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={'Dec 19\nBench press 100lb x5'}
              className={cx(AREA, 'mt-1.5 flex-1 text-base')}
            />
          </label>
          <Button type="submit" look="primary" className="min-h-12" disabled={!text.trim()}>
            Preview
          </Button>
        </form>
      </div>
    </Card>
  );
}

function Display() {
  const { settings: s } = useData();
  const save = repo.saveSettings;
  const zones = [...new Set([s.timeZone, ...Intl.supportedValuesOf('timeZone')])].sort();
  return (
    <Card title="Display and time zone">
      <div className="space-y-5">
        <div>
          <p className="mb-1.5 text-sm text-soft">Show lifts in</p>
          <Choice
            label="Show lifts in"
            value={s.displayUnit}
            options={[
              ['asLogged', 'As logged'],
              ['lb', 'lb'],
              ['kg', 'kg'],
            ]}
            onChange={(displayUnit) => void save({ displayUnit })}
          />
        </div>
        <div>
          <p className="mb-1.5 text-sm text-soft">Theme</p>
          <Choice
            label="Theme"
            value={s.theme}
            options={[
              ['system', 'System'],
              ['dark', 'Dark'],
              ['light', 'Light'],
            ]}
            onChange={(theme) => void save({ theme })}
          />
        </div>
        <Select
          label="Time zone"
          value={s.timeZone}
          options={zones.map((z) => [z, z.replaceAll('_', ' ')] as const)}
          onChange={(timeZone) => void save({ timeZone })}
        />
      </div>
    </Card>
  );
}
