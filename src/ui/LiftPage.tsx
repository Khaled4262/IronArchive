import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { formatDate } from '../domain/dates';
import { LineGraph } from './charts';
import { Button, Card, Choice, Empty, LinkButton, Page, ROW, Stat, TEXT_LINK, cx } from './components';
import { lbText, variantLabel } from './format';
import { useLift } from './lift';
import { SetLine, SetNumbers } from './SetLine';

const BACK = { to: '/lifts', name: 'Exercises' };

export default function LiftPage() {
  const { id = '' } = useParams();
  const [variant, setVariant] = useState<string>();
  const [metric, setMetric] = useState<'load' | 'e1rm'>('load');
  const [all, setAll] = useState(false);
  const lift = useLift(id, variant);
  const { exercise, unit, rows, best } = lift;
  if (!exercise)
    return (
      <Page title="Lift" back={BACK}>
        <Empty>This exercise is not here.</Empty>
      </Page>
    );
  const e1rm = Math.max(0, ...rows.map((r) => r.e1rmLb ?? 0));
  const shown = [...rows].reverse().slice(0, all ? undefined : 12);
  return (
    <Page
      title={exercise.name}
      back={BACK}
      action={<LinkButton to={`/lifts?edit=${id}`}>Edit exercise</LinkButton>}
    >
      {lift.variants.length > 1 && (
        <Choice
          label="Variation"
          value={lift.picked}
          wrap
          options={lift.variants.map((v) => [v, variantLabel(v) || 'Standard'] as const)}
          onChange={setVariant}
        />
      )}
      {!rows.length ? (
        <Empty>No sets logged yet.</Empty>
      ) : (
        <>
          <Card aria-label="Graph" className="space-y-6">
            <dl className="flex flex-wrap gap-x-14 gap-y-6">
              <Stat
                label="Top set"
                value={best?.top ? <SetNumbers set={best.top} exercise={exercise} best /> : 'None'}
                note={best && formatDate(best.session.date, true)}
              />
              {e1rm > 0 && <Stat label="Estimated 1RM" value={lbText(e1rm, unit)} />}
              <Stat label="Sets this year" value={lift.yearSets} />
            </dl>
            {lift.e1rm.length > 0 && (
              <div className="flex">
                <Choice
                  label="Graph"
                  value={metric}
                  options={[
                    ['load', 'Top set'],
                    ['e1rm', 'Estimated 1RM'],
                  ]}
                  onChange={setMetric}
                />
              </div>
            )}
            <LineGraph
              title={metric === 'load' ? 'Top set' : 'Estimated 1RM'}
              unit={unit}
              points={lift[metric]}
              height={380}
            />
          </Card>
          <Card flush title="Every session">
            <ul className="pb-2">
              {shown.map((r) => (
                <li key={r.session.id} className="first:[&>div]:before:hidden">
                  <div className={ROW}>
                    <Link
                      to={`/sessions/${r.session.id}`}
                      className={cx(TEXT_LINK, 'mx-0 -ml-3 w-20 shrink-0')}
                    >
                      {formatDate(r.session.date)}
                    </Link>
                    <SetLine sets={r.sets} exercise={exercise} />
                  </div>
                </li>
              ))}
            </ul>
            {rows.length > shown.length && (
              <div className="px-5 pb-5 sm:px-6">
                <Button onClick={() => setAll(true)}>Show all {rows.length}</Button>
              </div>
            )}
          </Card>
        </>
      )}
    </Page>
  );
}
