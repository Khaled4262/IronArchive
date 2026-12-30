import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { repo } from '../data/repo';
import { formatDate } from '../domain/dates';
import { dayOf } from '../domain/days';
import { SearchField, Sheet } from './components';
import { useData } from './data';
import { EXPORT, exportData } from './exportData';
import { bodyUnit } from './format';
import { Icon, type IconName } from './icons';
import { walk } from './Select';
import { PLACES } from './Shell';

interface Hit {
  name: string;
  detail: string;
  icon: IconName;
  /** More words that find it. */
  words?: string;
  run: () => unknown;
}
const MOST = 30;

/** One place to reach every page, setting, exercise and session. Nothing here can remove data. */
export function Search({ onClose }: { onClose: () => void }) {
  const { library, history, exercises, settings, today } = useData();
  const [query, setQuery] = useState('');
  const navigate = useNavigate();
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => form.current?.querySelector('input')?.focus(), []);
  const hits = useMemo<Hit[]>(() => {
    const to = (path: string) => () => navigate(path);
    const other = bodyUnit(settings) === 'kg' ? 'lb' : 'kg';
    return [
      ...PLACES.map((p) => ({ name: p.name, icon: p.icon, detail: 'Page', words: p.words, run: to(p.to) })),
      {
        name: 'Unclear ledger lines',
        icon: 'import',
        detail: 'Page',
        words: 'questions',
        run: to('/questions'),
      },
      {
        name: 'Import Data',
        icon: 'import',
        detail: 'Setting',
        words: 'add session paste notes restore file',
        run: to('/settings'),
      },
      {
        name: 'Theme',
        icon: 'settings',
        detail: 'Setting',
        words: 'dark light system',
        run: to('/settings'),
      },
      {
        name: 'Show lifts in',
        icon: 'settings',
        detail: 'Setting',
        words: 'unit kg lb',
        run: to('/settings'),
      },
      { name: 'Time zone', icon: 'settings', detail: 'Setting', run: to('/settings') },
      {
        name: EXPORT,
        icon: 'export',
        detail: 'Action',
        words: 'back up backup save history',
        run: () => exportData(today),
      },
      {
        name: `Switch bodyweight to ${other}`,
        icon: 'weight' as const,
        detail: 'Action',
        words: 'unit',
        run: () => repo.saveSettings({ bodyweightUnit: other }),
      },
      ...library.map((e) => ({
        name: e.name,
        icon: 'exercises' as const,
        detail: 'Exercise',
        words: e.aliases.join(' '),
        run: to(`/lifts/${e.id}`),
      })),
      ...history.toReversed().map((s) => ({
        name: `${formatDate(s.date, true)} ${s.title ?? dayOf(s, exercises)?.name ?? ''}`,
        icon: 'sessions' as const,
        detail: 'Session',
        run: to(`/sessions/${s.id}`),
      })),
    ];
  }, [library, history, exercises, settings, today, navigate]);

  const typed = query.toLowerCase().split(/\s+/).filter(Boolean);
  const shown = hits
    .filter((h) => typed.every((w) => `${h.name} ${h.words ?? ''}`.toLowerCase().includes(w)))
    .slice(0, MOST);
  const run = (hit: Hit) => {
    onClose();
    void hit.run();
  };
  return (
    <Sheet title="Search" onClose={onClose}>
      {/* eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- arrows only move the focus */}
      <form
        ref={form}
        onSubmit={(e) => {
          e.preventDefault();
          if (shown[0]) run(shown[0]);
        }}
        onKeyDown={(e) => walk(e, 'input, li button')}
      >
        <div className="flex">
          <SearchField label="Page, setting, exercise or date" value={query} onChange={setQuery} />
        </div>
        <ul className="-mx-3 mt-3 h-[50dvh] overflow-y-auto overscroll-contain">
          {shown.map((h, i) => (
            <li key={i}>
              <button
                type="button"
                className="flex min-h-12 w-full items-center gap-4 rounded-2xl px-3 text-left font-medium transition-colors hover:bg-raised focus-visible:-outline-offset-2"
                onClick={() => run(h)}
              >
                <Icon name={h.icon} className="text-soft" />
                <span className="min-w-0 flex-1 truncate">{h.name}</span>
                <span className="shrink-0 text-sm font-normal text-soft">{h.detail}</span>
              </button>
            </li>
          ))}
          {!shown.length && <li className="px-3 py-4 text-soft">No matches. Try fewer letters.</li>}
        </ul>
      </form>
    </Sheet>
  );
}
