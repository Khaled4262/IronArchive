import { useState } from 'react';
import { formatDate } from '../domain/dates';
import type { Answer, OpenItem, Question } from '../domain/review';
import type { Exercise } from '../domain/types';
import { Button, IconButton, NumberInput } from './components';
import { ExercisePicker } from './ExercisePicker';
import { Icon } from './icons';

/** Up to this many lines are shown without a tap. */
const FEW = 2;

interface Props {
  question: Question;
  exercises: Map<string, Exercise>;
  onAnswer: (answer: Answer) => void;
  onOpen: (item: OpenItem) => void;
  /** Takes the question off the list without an answer. */
  onDismiss?: () => void;
}

export function QuestionCard({ question: q, exercises, onAnswer, onOpen, onDismiss }: Props) {
  const [picking, setPicking] = useState(false);
  const [weight, setWeight] = useState<number>();
  const exercise = exercises.get(q.exerciseId);
  const guess = q.code === 'exercise' && !q.items[0].entry.nameText ? exercise : undefined;
  const single = q.items.length === 1;

  const lines = (
    <ul className="text-sm">
      {q.items.map((item) => (
        <li key={item.set.id}>
          <button
            type="button"
            className="-mx-3 flex min-h-10 w-[calc(100%+1.5rem)] items-center gap-3 rounded-xl px-3 text-left hover:bg-raised"
            onClick={() => onOpen(item)}
          >
            <span className="w-14 shrink-0 text-soft">{formatDate(item.session.date)}</span>
            <code className="whitespace-pre-wrap">{item.set.rawText}</code>
          </button>
        </li>
      ))}
    </ul>
  );

  return (
    <li className="flex flex-col rounded-3xl bg-card p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <h2 className="text-lg font-semibold">{q.title}</h2>
        {onDismiss && (
          <IconButton
            icon="close"
            size={18}
            label={`Remove from the list: ${q.title}`}
            className="-mr-2 -mt-2"
            onClick={(e) => {
              // The next card takes this place, so the keyboard stays where it was.
              const card = e.currentTarget.closest('li');
              const next = card?.nextElementSibling ?? card?.previousElementSibling;
              next?.querySelector('button')?.focus();
              onDismiss();
            }}
          />
        )}
      </div>
      {q.detail && <p className="text-sm text-soft">{q.detail}</p>}
      {q.items.length > FEW ? (
        <details className="my-2">
          <summary className="flex min-h-10 items-center gap-1 text-sm text-soft hover:text-ink">
            <Icon name="right" size={16} className="fold transition-transform" />
            {q.items.length} lines
          </summary>
          {lines}
        </details>
      ) : (
        <div className="my-2">{lines}</div>
      )}
      <div className="mt-auto flex flex-wrap items-end gap-2">
        {q.code === 'exercise' && (
          <>
            {guess && !q.perHandName && (
              <Button onClick={() => onAnswer({ kind: 'exercise', exerciseId: guess.id })}>
                Yes, {guess.name}
              </Button>
            )}
            {!guess &&
              q.suggestExerciseIds?.slice(0, 2).map((id) => (
                <Button key={id} onClick={() => onAnswer({ kind: 'exercise', exerciseId: id })}>
                  {exercises.get(id)?.name}
                </Button>
              ))}
            <Button onClick={() => setPicking(true)}>Other exercise</Button>
          </>
        )}
        {q.code === 'unit' &&
          (['lb', 'kg'] as const).map((unit) => (
            <Button key={unit} onClick={() => onAnswer({ kind: 'unit', unit })}>
              {unit === q.suggestUnit ? `${unit} (fits better)` : unit}
            </Button>
          ))}
        {q.code === 'stackWeight' && (
          <>
            <NumberInput
              label={`Stack weight in ${exercise?.defaultUnit}`}
              value={weight}
              onChange={setWeight}
              className="max-w-28"
            />
            <span className="self-center">{exercise?.defaultUnit}</span>
            <Button disabled={!weight} onClick={() => weight && onAnswer({ kind: 'stack', weight })}>
              Save
            </Button>
          </>
        )}
        {q.code === 'setCount' && q.suggestSets && (
          <>
            <Button onClick={() => onAnswer({ kind: 'sets' })}>Sets</Button>
            <Button onClick={() => onAnswer({ kind: 'accept' })}>Reps</Button>
          </>
        )}
        {!['exercise', 'unit', 'stackWeight'].includes(q.code) &&
          !(q.code === 'setCount' && q.suggestSets) && (
            <>
              <Button onClick={() => onAnswer({ kind: 'accept' })}>Correct as is</Button>
              {single && <Button onClick={() => onOpen(q.items[0])}>Edit</Button>}
            </>
          )}
      </div>
      {picking && (
        <ExercisePicker
          title={`Which exercise is "${q.name}"?`}
          suggested={q.suggestExerciseIds}
          initialName={q.name}
          onClose={() => setPicking(false)}
          onPick={(e) => {
            setPicking(false);
            onAnswer({ kind: 'exercise', exerciseId: e.id });
          }}
        />
      )}
    </li>
  );
}
