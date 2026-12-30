import { useState } from 'react';
import type { LineOverride } from '../domain/parse';
import type { Exercise, SetEntry, Unit } from '../domain/types';
import { Button, Choice, NumberField, Sheet } from './components';
import { ExercisePicker } from './ExercisePicker';
import { Icon } from './icons';

interface LineEditorProps {
  line: number;
  raw: string;
  set: SetEntry | undefined;
  exercise: Exercise | undefined;
  onSave: (change: LineOverride) => void;
  onExercise: (exercise: Exercise) => void;
  onClose: () => void;
}

/** Corrects how one line of the preview was read. */
export function LineEditor({ line, raw, set, exercise, onSave, onExercise, onClose }: LineEditorProps) {
  const field =
    exercise?.loadKind === 'bodyweightPlus'
      ? 'addedLoad'
      : exercise?.loadKind === 'distance'
        ? 'totalLoad'
        : 'load';
  const [load, setLoad] = useState(set?.[field]);
  const [unit, setUnit] = useState<Unit>(set?.unit ?? exercise?.defaultUnit ?? 'lb');
  const [reps, setReps] = useState(set?.reps);
  const [picking, setPicking] = useState(false);
  if (picking) {
    return (
      <ExercisePicker
        title="Exercise for this line"
        onClose={() => setPicking(false)}
        onPick={(e) => {
          onExercise(e);
          setPicking(false);
        }}
      />
    );
  }
  return (
    <Sheet title={`Line ${line}`} onClose={onClose}>
      <div className="space-y-4">
        <code className="block rounded-2xl bg-raised px-4 py-3">{raw}</code>
        <Button className="w-full" onClick={() => setPicking(true)}>
          {exercise?.name}
          <Icon name="right" size={16} className="text-soft" />
        </Button>
        <div className="grid grid-cols-2 gap-3">
          <NumberField
            label={
              field === 'addedLoad' ? 'Added load' : exercise?.loadKind === 'perHand' ? 'Per hand' : 'Load'
            }
            value={load}
            onChange={setLoad}
          />
          <NumberField label="Reps" value={reps} onChange={setReps} />
        </div>
        <Choice
          label="Unit"
          value={unit}
          options={[
            ['lb', 'lb'],
            ['kg', 'kg'],
          ]}
          onChange={setUnit}
        />
        <Button
          look="primary"
          className="w-full"
          onClick={() =>
            onSave({
              set: {
                [field]: load,
                unit: load === undefined ? undefined : unit,
                reps,
                ...(reps && set?.failed && { failed: false, setType: 'normal' as const }),
              },
            })
          }
        >
          Save
        </Button>
        <Button look="danger" className="w-full" onClick={() => onSave({ skip: true })}>
          Leave this line out
        </Button>
      </div>
    </Sheet>
  );
}
