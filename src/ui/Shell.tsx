import { useMemo } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { collectQuestions } from '../domain/review';
import { cx } from './components';
import { useData } from './data';
import { Icon, type IconName } from './icons';

export interface Place {
  to: string;
  name: string;
  icon: IconName;
  /** More words that find it in the search. */
  words?: string;
  /** An orange line sets it apart from the one above, in the side bar. */
  lineAbove?: boolean;
}

/** The side bar, in a fixed order. */
export const PLACES: Place[] = [
  { to: '/', name: 'Home', icon: 'home', words: 'gym journey weigh-in' },
  { to: '/sessions', name: 'Sessions', icon: 'sessions', words: 'history', lineAbove: true },
  { to: '/lifts', name: 'Exercises', icon: 'exercises', words: 'lifts' },
  { to: '/body', name: 'Body Weights', icon: 'weight', words: 'bodyweight' },
  { to: '/measurements', name: 'Body Measurements', icon: 'measure', words: 'arms waist chest thigh size' },
  { to: '/settings', name: 'Settings', icon: 'settings', lineAbove: true },
  { to: '/recap', name: 'Year Recap', icon: 'recap', words: 'favorite heaviest lifts' },
];
const BODY = PLACES.filter((p) => p.name.startsWith('Body '));

const isAt = (to: string, pathname: string) => (to === '/' ? pathname === '/' : pathname.startsWith(to));

/** The side bar on a laptop, and tabs under the thumb on a phone. */
export function Shell({ onSearch }: { onSearch: () => void }) {
  return (
    <>
      <SideBar onSearch={onSearch} />
      <Tabs />
    </>
  );
}

function SideBar({ onSearch }: { onSearch: () => void }) {
  const { history, exercises } = useData();
  const unclear = useMemo(() => collectQuestions(history, exercises).length, [history, exercises]);
  return (
    <nav
      aria-label="Main"
      className="fixed inset-y-0 left-0 z-20 flex w-(--left) flex-col overflow-y-auto bg-side px-3 py-5 max-md:hidden"
    >
      <button
        type="button"
        className="mb-5 flex min-h-10 w-full shrink-0 items-center gap-3 rounded-xl bg-raised px-3 text-soft transition-colors hover:text-ink"
        onClick={onSearch}
      >
        <Icon name="search" size={18} />
        Search
        <kbd className="ml-auto font-sans text-xs">Ctrl K</kbd>
      </button>
      <ul className="space-y-0.5">
        {PLACES.map(({ to, name, icon, lineAbove }) => (
          <li
            key={to}
            className={cx(
              lineAbove &&
                'relative mt-3 pt-3.5 before:absolute before:inset-x-3 before:top-0 before:h-0.5 before:rounded-full before:bg-accent',
            )}
          >
            <NavLink
              to={to}
              end={to === '/'}
              className={({ isActive }) =>
                cx(
                  'flex min-h-11 items-center gap-3 rounded-xl px-3 transition-colors duration-150',
                  isActive ? 'bg-ink font-semibold text-bg' : 'text-soft hover:bg-raised hover:text-ink',
                )
              }
            >
              <Icon name={icon} />
              <span className="truncate">{name}</span>
              {to === '/settings' && unclear > 0 && (
                <span className="ml-auto text-sm" title={`${unclear} unclear ledger lines`}>
                  {unclear}
                  <span className="sr-only"> unclear</span>
                </span>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

function Tabs() {
  const { pathname } = useLocation();
  const inBody = BODY.some((p) => isAt(p.to, pathname));
  const tabs = PLACES.filter((p) => p !== BODY[1]).map((p) =>
    p === BODY[0]
      ? { ...p, name: 'Body', icon: 'body' as const, on: inBody }
      : { ...p, name: p.name.replace('Year ', ''), on: isAt(p.to, pathname) },
  );
  return (
    <nav
      aria-label="Tabs"
      className="fixed inset-x-0 bottom-0 z-20 border-t border-line bg-side pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <ul className="grid grid-cols-6">
        {tabs.map(({ to, name, icon, on }) => (
          <li key={to}>
            <NavLink
              to={to}
              aria-current={on ? 'page' : undefined}
              className={cx(
                'flex h-16 w-full flex-col items-center justify-center gap-1 text-xs',
                on ? 'font-semibold text-ink' : 'text-soft',
              )}
            >
              <Icon name={icon} size={24} />
              {name}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** On a phone the two body pages share a tab, so they switch here. */
export const BodySwitch = () => (
  <nav aria-label="Body" className="mb-5 flex rounded-full bg-raised p-1 md:hidden">
    {BODY.map((p) => (
      <NavLink
        key={p.to}
        to={p.to}
        replace
        className={({ isActive }) =>
          cx(
            'flex min-h-10 flex-1 items-center justify-center rounded-full',
            isActive ? 'bg-ink font-semibold text-bg' : 'text-soft',
          )
        }
      >
        {p.name.replace('Body ', '')}
      </NavLink>
    ))}
  </nav>
);
