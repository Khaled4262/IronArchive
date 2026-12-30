import { isIsoDate } from './dates';

export interface GithealthBackup {
  version: 1;
  lockedDays: string[];
  exportedAt: string;
}

export function readGithealth(data: unknown): { days: string[]; rejected: string[] } | undefined {
  if (typeof data !== 'object' || data === null) return undefined;
  const { version, lockedDays } = data as Partial<GithealthBackup>;
  if (version !== 1 || !Array.isArray(lockedDays)) return undefined;
  return {
    days: [...new Set(lockedDays.filter(isIsoDate))].sort(),
    rejected: lockedDays.filter((d) => !isIsoDate(d)).map(String),
  };
}
