import { useState } from 'react';
import { repo } from '../data/repo';
import { latestWeight } from '../domain/bodyweight';
import { hourIn } from '../domain/dates';
import { fromLb, isBodyValue, toLb } from '../domain/units';
import { Button, Card, Stepper, Toggle } from './components';
import { useData } from './data';
import { DateField } from './DateField';
import { bodyUnit, round1 } from './format';
import { useToast } from './toast';
import { ignoreRepeat, useOnce } from './useOnce';

/** Days with a weigh-in, for the calendar. */
export const useMarked = () => new Set(useData().weighIns.map((w) => w.date));

export function WeighIn() {
  const { weighIns, settings, today } = useData();
  const last = latestWeight(weighIns);
  const unit = bodyUnit(settings);
  // Kept in lb, so switching units back and forth never changes it.
  const [typedLb, setTypedLb] = useState<number>();
  /** Today until another day is picked, also when the app stays open past midnight. */
  const [picked, setPicked] = useState<string>();
  const date = picked ?? today;
  const [fasted, setFasted] = useState(() => hourIn(settings.timeZone) < 11);
  const marked = useMarked();
  const toast = useToast();
  const once = useOnce();
  // The last weight is the starting point, so a normal day is one or two taps.
  const weightLb = typedLb ?? last?.weightLb;
  const save = async () => {
    if (!isBodyValue(weightLb)) return;
    const id = await repo.add('bodyweight', { date, weightLb, fasted });
    setTypedLb(undefined);
    toast('Weigh-in added', () => void repo.remove('bodyweight', id));
  };
  return (
    <Card title="Weigh-in">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void once(save);
        }}
      >
        <Stepper
          label="Weight"
          suffix={unit}
          value={weightLb && round1(fromLb(weightLb, unit))}
          step={1}
          min={0}
          onChange={(n) => setTypedLb(n === undefined ? undefined : toLb(n, unit))}
        />
        <DateField label="Date" value={date} max={today} marked={marked} onChange={setPicked} />
        <Toggle label="Fasted" checked={fasted} onChange={setFasted} />
        <Button
          type="submit"
          look="primary"
          className="min-h-14 w-full text-lg"
          disabled={!isBodyValue(weightLb)}
          onClick={ignoreRepeat}
        >
          Weigh-in
        </Button>
      </form>
    </Card>
  );
}
