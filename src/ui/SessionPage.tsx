import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { db } from '../data/db';
import { repo } from '../data/repo';
import { formatDay } from '../domain/dates';
import { sessionName } from '../domain/days';
import { UNSORTED_ID } from '../domain/library';
import { isFailed } from '../domain/session';
import { sessionVolumeLb } from '../domain/strength';
import type { EditRecord, Session } from '../domain/types';
import { Button, Card, Confirm, Empty, Page } from './components';
import { useData } from './data';
import { DateField } from './DateField';
import { lbText, setRemarks } from './format';
import { Icon } from './icons';
import { NoteField } from './NoteField';
import { SessionEditor } from './SessionEditor';
import { SetNumbers } from './SetLine';
import { useToast } from './toast';

export function SessionPage() {
  const { id = '' } = useParams();
  return <SessionView key={id} id={id} />;
}

function SessionView({ id }: { id: string }) {
  const { history, today } = useData();
  const [params] = useSearchParams();
  const [editing, setEditing] = useState(params.has('edit'));
  const [deleting, setDeleting] = useState(false);
  const navigate = useNavigate();
  const toast = useToast();
  const session = history.find((s) => s.id === id);
  if (!session)
    return (
      <Page title="Session" back={BACK}>
        <Empty>This session is not here. It may have been deleted.</Empty>
      </Page>
    );

  const sameDate = history.some((s) => s.date === session.date && s.id !== id);
  const remove = async () => {
    await repo.remove('sessions', id);
    await navigate('/sessions');
    toast('Session deleted', () => void repo.restore('sessions', id));
  };

  return (
    <Page
      title={editing ? formatDay(session.date) : undefined}
      back={BACK}
      action={
        <Button
          look={editing ? 'primary' : 'plain'}
          className="min-w-20"
          onClick={() => setEditing(!editing)}
        >
          {editing ? 'Done' : 'Edit'}
        </Button>
      }
    >
      {editing && (
        <Card className="grid gap-4 sm:grid-cols-2">
          <DateField
            label="Date"
            value={session.date}
            max={today}
            marked={new Set(history.map((s) => s.date))}
            hint={sameDate ? 'There is another session on this date.' : undefined}
            onChange={(date) => void repo.updateSession(id, (s) => void (s.date = date))}
          />
          <NoteField
            label="Title"
            value={session.title}
            onSave={(title) =>
              void repo.updateSession(id, (s) => void (title ? (s.title = title) : delete s.title))
            }
          />
          <div className="sm:col-span-2">
            <NoteField
              multiline
              label="Note"
              value={session.notes}
              onSave={(notes) =>
                void repo.updateSession(id, (s) => void (notes ? (s.notes = notes) : delete s.notes))
              }
            />
          </div>
        </Card>
      )}
      {editing ? (
        <div className="space-y-5 pb-64">
          <SessionEditor session={session} />
          <EditHistory sessionId={id} />
          <Button look="danger" onClick={() => setDeleting(true)}>
            Delete session
          </Button>
        </div>
      ) : (
        <Paper session={session} />
      )}
      {deleting && (
        <Confirm
          title="Delete this session?"
          text="It is removed from every list and total. You can undo this for a few seconds."
          action="Delete"
          onYes={() => void remove()}
          onClose={() => setDeleting(false)}
        />
      )}
    </Page>
  );
}

/** The session as it stands in a notebook: the day, what it came to, and one line for each exercise. */
function Paper({ session }: { session: Session }) {
  const { exercises, prs, settings, weighIns } = useData();
  const volume = sessionVolumeLb(session, {
    exercises,
    weighIns,
    fallbackBodyweightLb: settings.fallbackBodyweightLb,
  });
  const totals = [
    ['Sets', session.entries.reduce((n, e) => n + e.sets.filter((s) => !isFailed(s)).length, 0)],
    ['Volume', lbText(volume, settings.displayUnit, 0)],
    ['PRs', prs.filter((p) => p.sessionId === session.id).length],
  ];
  return (
    <article className="paper min-w-0 rounded-2xl">
      <h1>{formatDay(session.date)}</h1>
      <p className="mt-[var(--rule)]">{sessionName(session, exercises)}</p>
      {!session.isPlaceholder && (
        <ul aria-label="Totals" className="mt-[var(--rule)]">
          {totals.map(([name, value]) => (
            <li key={name}>
              <span aria-hidden>* </span>
              {name} {value}
            </li>
          ))}
        </ul>
      )}
      <ul aria-label="Exercises" className="mt-[var(--rule)] empty:hidden">
        {session.entries.map((e) => {
          const exercise = exercises.get(e.exerciseId);
          return (
            <li
              key={e.id}
              className="grid grid-cols-[1.25rem_1fr] gap-x-1 @3xl:grid-cols-[1.25rem_15rem_1fr]"
            >
              <span aria-hidden>-</span>
              <h2 className="font-medium">
                {exercise && exercise.id !== UNSORTED_ID ? (
                  <Link to={`/lifts/${exercise.id}`} className="underline-offset-4 hover:underline">
                    {exercise.name}
                  </Link>
                ) : (
                  `"${e.nameText}"`
                )}
              </h2>
              <div className="min-w-0 @max-3xl:col-start-2">
                <ul className="flex flex-wrap gap-x-7">
                  {e.sets.map((s) => {
                    const remarks = setRemarks(s);
                    return (
                      <li key={s.id}>
                        <SetNumbers set={s} exercise={exercise} />
                        {remarks && <span className="ml-2 text-soft">{remarks}</span>}
                      </li>
                    );
                  })}
                </ul>
                {e.notes && <p className="whitespace-pre-line text-soft">{e.notes}</p>}
              </div>
            </li>
          );
        })}
      </ul>
      {!session.entries.length && (
        <p className="text-soft">Nothing was written down. Press Edit to add exercises.</p>
      )}
      {session.notes && <p className="whitespace-pre-line">{session.notes}</p>}
    </article>
  );
}

const BACK = { to: '/sessions', name: 'Sessions' };

const show = (value: unknown): string =>
  value === undefined ? 'empty' : typeof value === 'object' ? JSON.stringify(value) : String(value);

function EditHistory({ sessionId }: { sessionId: string }) {
  const { exercises } = useData();
  const edits = useLiveQuery(() => db.edits.where('sessionId').equals(sessionId).toArray(), [sessionId]);
  const raw = useLiveQuery(() => db.sessions.get(sessionId), [sessionId]);
  if (!edits?.length) return null;
  const nameOf = (e: EditRecord) => {
    const entry = raw?.entries.find((x) => x.sets.some((s) => s.id === e.setId));
    if (!entry) return '';
    const at = entry.sets.findIndex((s) => s.id === e.setId) + 1;
    return `${exercises.get(entry.exerciseId)?.name ?? ''} set ${at}: `;
  };
  const value = (e: EditRecord, v: unknown) =>
    e.field === 'exercise' ? (exercises.get(String(v))?.name ?? '') : show(v);
  return (
    <details className="rounded-3xl bg-card px-5 sm:px-6">
      <summary className="flex min-h-14 items-center justify-between gap-4 font-medium">
        Edit history ({edits.length})
        <Icon name="right" size={16} className="fold text-soft transition-transform" />
      </summary>
      <ul className="pb-4">
        {[...edits]
          .sort((a, b) => b.at.localeCompare(a.at))
          .map((e) => (
            <li key={e.id} className="py-2">
              {nameOf(e)}
              {e.field} {value(e, e.oldValue)} → {value(e, e.newValue)}{' '}
              <span className="text-soft">{new Date(e.at).toLocaleString('en-CA')}</span>
            </li>
          ))}
      </ul>
    </details>
  );
}
