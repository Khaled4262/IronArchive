import { isOpen } from '../domain/session';
import type {
  Exercise,
  Measurement,
  MeasurementSite,
  SetEntry,
  Settings,
  Unit,
  LoadKind,
} from '../domain/types';
import { convert, fmt, fromLb } from '../domain/units';

export type DisplayUnit = Settings['displayUnit'];

export function weightText(value: number, unit: Unit, display: DisplayUnit): string {
  const to = display === 'asLogged' ? unit : display;
  return `${fmt(convert(value, unit, to))} ${to}`;
}

/** Totals and estimates have no logged unit, so they follow the toggle and otherwise use lb. */
export const lbText = (lb: number, display: DisplayUnit, digits = 1) => {
  const unit = display === 'kg' ? 'kg' : 'lb';
  return `${fmt(fromLb(lb, unit), digits)} ${unit}`;
};

export const chartUnit = (display: DisplayUnit): Unit => (display === 'kg' ? 'kg' : 'lb');

export const bodyUnit = (s: Settings): Unit => s.bodyweightUnit ?? chartUnit(s.displayUnit);

export const round1 = (value: number) => Math.round(value * 10) / 10;

export function loadText(set: SetEntry, exercise: Exercise | undefined, display: DisplayUnit): string {
  const unit = set.unit ?? exercise?.defaultUnit ?? 'lb';
  const w = (n: number) => weightText(n, unit, display);
  switch (exercise?.loadKind) {
    case 'bodyweightPlus':
      if (!set.addedLoad) return 'Bodyweight';
      return `${set.addedLoad > 0 ? '+' : '−'}${w(Math.abs(set.addedLoad))}`;
    case 'distance':
      return set.totalLoad === undefined ? 'No load' : w(set.totalLoad);
  }
  const extra = set.extraLoad ? ` + ${w(set.extraLoad)}` : set.extraLoadUnknown ? ' + extra' : '';
  if (set.loadIsFullStack) return `Stack${set.load === undefined ? '' : ` (${w(set.load)})`}${extra}`;
  if (set.load === undefined) return 'No load';
  return `${w(set.load)}${set.perHand ? ' each' : ''}${extra}`;
}

export function repsText(set: SetEntry): string {
  if (set.setType === 'failedAttempt') return 'failed';
  if (set.reps === undefined) return 'no reps';
  if (set.repsLeft !== undefined) return `R${fmt(set.reps)} L${fmt(set.repsLeft)}`;
  return `${fmt(set.reps)}${set.assistedReps ? ` + ${set.assistedReps} help` : ''}${set.setType === 'amrap' ? '+' : ''}`;
}

export function setText(set: SetEntry, exercise: Exercise | undefined, display: DisplayUnit): string {
  if (exercise?.loadKind === 'distance') {
    return `${loadText(set, exercise, display)}, ${set.distanceM === undefined ? 'no distance' : `${fmt(set.distanceM)} m`}`;
  }
  if (set.setType === 'failedAttempt') return `${loadText(set, exercise, display)}, failed`;
  const drops = (set.segments ?? [])
    .map((p) => ` → ${weightText(p.load, p.unit, display)} × ${p.reps === undefined ? '?' : fmt(p.reps)}`)
    .join('');
  return `${loadText(set, exercise, display)} × ${repsText(set)}${drops}`;
}

/** What the plain numbers leave out: grip, comments and things still to check. */
export const setRemarks = (set: SetEntry) =>
  [
    ...set.tags,
    set.note,
    set.review?.some((f) => !f.dismissed) ? 'open question' : isOpen(set) && 'not counted',
    set.incomplete && 'incomplete',
  ]
    .filter(Boolean)
    .join(', ');

export const SITE_NAMES: Record<MeasurementSite, string> = {
  armL: 'Left arm',
  armR: 'Right arm',
  waistNavel: 'Waist at navel',
  chest: 'Chest',
  thighL: 'Left thigh',
  thighR: 'Right thigh',
  other: 'Other',
};

export const siteName = (m: Measurement) => (m.site === 'other' && m.note) || SITE_NAMES[m.site];

export const variantLabel = (variant: string) => variant.split('|').slice(1).join(', ');

export function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

export const LOAD_KINDS: [LoadKind, string][] = [
  ['external', 'Weight'],
  ['perHand', 'Dumbbells'],
  ['stack', 'Stack'],
  ['bodyweightPlus', 'Bodyweight'],
  ['distance', 'Carry'],
];

/** "frontDelt" as "Front delt". */
export const muscleName = (m: string) => {
  const words = m.replace(/([A-Z])/g, ' $1').toLowerCase();
  return words[0].toUpperCase() + words.slice(1);
};
