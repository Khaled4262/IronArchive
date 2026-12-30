import { useState } from 'react';
import { repo } from '../data/repo';
import { Button, Sheet, TextField } from './components';
import { useData } from './data';
import { DateField } from './DateField';
import { useToast } from './toast';
import { useOnce } from './useOnce';

export function AddPlaceholder({ onClose }: { onClose: () => void }) {
  const { today, history } = useData();
  const [picked, setPicked] = useState<string>();
  const date = picked ?? today;
  const [title, setTitle] = useState('');
  const toast = useToast();
  const once = useOnce();
  const save = async () => {
    const id = await repo.add('sessions', {
      date,
      ...(title.trim() && { title: title.trim() }),
      entries: [],
      source: 'app',
      isPlaceholder: true,
    });
    onClose();
    toast('Workout added', () => void repo.remove('sessions', id));
  };
  return (
    <Sheet title="Add unlogged workout" onClose={onClose}>
      <div className="space-y-4">
        <p className="text-soft">
          Counts toward total workouts. It has no sets, so it does not affect volume or PRs.
        </p>
        <DateField
          label="Date"
          value={date}
          max={today}
          marked={new Set(history.map((s) => s.date))}
          onChange={setPicked}
        />
        <TextField label="Title (optional)" value={title} onChange={setTitle} />
        <Button look="primary" className="min-h-12 w-full" onClick={(e) => void once(save, e)}>
          Add
        </Button>
      </div>
    </Sheet>
  );
}
