import { formatDate } from '../domain/dates';
import type { Keep, Twin } from '../domain/twins';
import type { BodyweightEntry, Exercise, Measurement, Session } from '../domain/types';
import { Card, Choice } from './components';
import { ownSets } from './copyText';
import { useData } from './data';
import { bodyUnit, lbText, siteName } from './format';

const KEEP: [Keep, string][] = [
  ['here', 'The one here'],
  ['file', 'The one in the file'],
  ['both', 'Both'],
];

export interface Differing {
  sessions: Twin<Session>[];
  bodyweight: Twin<BodyweightEntry>[];
  measurements: Twin<Measurement>[];
}

interface TwinsCardProps {
  differing: Differing;
  /** What to keep, by the id in the file. */
  picks: Record<string, Keep>;
  /** The library with what the file adds to it. */
  exercises: Map<string, Exercise>;
  onPick: (picks: Record<string, Keep>) => void;
}

/** Asks what to keep of each day that is here and in the file, not quite the same. */
export function TwinsCard({ differing, picks, exercises, onPick }: TwinsCardProps) {
  const { settings } = useData();
  const session = (one: Session, other: Session) => {
    const sets = one.entries.reduce((n, e) => n + e.sets.length, 0);
    const only = ownSets(one, [other], exercises, settings.displayUnit);
    const more = [
      only.length > 0 && `Only in this one: ${only.join('; ')}`,
      one.title !== other.title && one.title && `Title: ${one.title}`,
      one.notes !== other.notes && one.notes && `Note: ${one.notes}`,
      one.bodyweightLbAtSession !== other.bodyweightLbAtSession &&
        one.bodyweightLbAtSession !== undefined &&
        `Bodyweight: ${lbText(one.bodyweightLbAtSession, bodyUnit(settings))}`,
    ].filter(Boolean);
    return [`${sets} ${sets === 1 ? 'set' : 'sets'}`, ...more].join('. ');
  };
  const weighIn = (w: BodyweightEntry) =>
    [lbText(w.weightLb, bodyUnit(settings)), w.fasted ? 'fasted' : 'not fasted', w.note]
      .filter(Boolean)
      .join(', ');
  const measurement = (m: Measurement) =>
    [`${m.valueIn} in`, m.site !== 'other' && m.note].filter(Boolean).join(', ');

  const rows = [
    ...differing.sessions.map(({ here, file }) => ({
      id: file.id,
      day: formatDate(file.date, true),
      what: 'Session',
      here: session(here, file),
      file: session(file, here),
    })),
    ...differing.bodyweight.map(({ here, file }) => ({
      id: file.id,
      day: formatDate(file.date, true),
      what: 'Weigh-in',
      here: weighIn(here),
      file: weighIn(file),
    })),
    ...differing.measurements.map(({ here, file }) => ({
      id: file.id,
      day: formatDate(file.date, true),
      what: siteName(file),
      here: measurement(here),
      file: measurement(file),
    })),
  ];
  return (
    <Card title="Here and in the file, with a difference">
      {rows.length > 1 && (
        <div className="mb-4 space-y-2">
          <p className="text-soft">All {rows.length} at once, or one by one below.</p>
          <Choice
            label="Which one to keep of all of them"
            value={KEEP.find(([k]) => rows.every((r) => picks[r.id] === k))?.[0]}
            options={KEEP}
            wrap
            onChange={(keep) => onPick(Object.fromEntries(rows.map((r) => [r.id, keep])))}
          />
        </div>
      )}
      <ul className="space-y-4">
        {rows.map((r) => (
          <li key={r.id} className="space-y-3 border-t border-line pt-4 first:border-0 first:pt-0">
            <p>
              <strong>{r.day}</strong>, {r.what}. Which one do you want to keep?
            </p>
            <ul className="space-y-1 text-soft">
              <li>Here: {r.here}</li>
              <li>In the file: {r.file}</li>
            </ul>
            <Choice
              label={`Which ${r.what} of ${r.day} to keep`}
              value={picks[r.id]}
              options={KEEP}
              wrap
              onChange={(keep) => onPick({ ...picks, [r.id]: keep })}
            />
          </li>
        ))}
      </ul>
    </Card>
  );
}
