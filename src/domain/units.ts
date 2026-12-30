import type { Unit } from './types';

export const LB_PER_KG = 2.20462;

export const toLb = (value: number, unit: Unit) => (unit === 'kg' ? value * LB_PER_KG : value);
export const fromLb = (value: number, unit: Unit) => (unit === 'kg' ? value / LB_PER_KG : value);
export const convert = (value: number, from: Unit, to: Unit) =>
  from === to ? value : fromLb(toLb(value, from), to);

/** A bodyweight in lb or a measurement in inches that can be real. What is saved is what a backup reads. */
export const isBodyValue = (value: unknown): value is number =>
  typeof value === 'number' && value > 0 && value <= 2000;

/** At most one decimal, for display only. Stored values are never rounded. */
export const fmt = (value: number, digits = 1) =>
  value.toLocaleString('en-CA', { maximumFractionDigits: digits });
