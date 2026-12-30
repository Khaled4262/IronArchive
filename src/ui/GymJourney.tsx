import { heaviestLb, JOURNEY } from '../domain/journey';
import { fromLb } from '../domain/units';
import { Card, cx } from './components';
import { useData } from './data';

export function GymJourney() {
  const { history, exercises } = useData();
  return (
    <Card title="Gym journey">
      <ChalkFilter />
      <div className="space-y-6">
        {JOURNEY.map(({ exerciseId, targetsLb }) => {
          const exercise = exercises.get(exerciseId);
          if (!exercise) return null;
          const best = heaviestLb(history, exercise);
          return (
            <section key={exerciseId}>
              <h3 className="text-soft">{exercise.name}, lb</h3>
              <ul className="mt-2 grid grid-cols-3">
                {targetsLb.map((target) => (
                  <li key={target}>
                    <span
                      className={cx(
                        'big relative inline-block text-5xl sm:text-7xl',
                        best >= target && 'text-soft',
                      )}
                    >
                      {target}
                      {best >= target && (
                        <>
                          <ChalkLine />
                          <span className="sr-only"> achieved</span>
                        </>
                      )}
                    </span>
                    <p className="mt-1 text-soft">{Math.round(fromLb(target, 'kg'))} kg</p>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </Card>
  );
}

const CHALK = 'chalk';

/** Roughens the edge of a line and leaves gaps in it, as chalk does on a board. */
const ChalkFilter = () => (
  <svg aria-hidden className="absolute size-0">
    <filter id={CHALK} x="-10%" y="-20%" width="120%" height="140%">
      <feTurbulence type="fractalNoise" baseFrequency="0.22 0.3" numOctaves="4" seed="4" result="grain" />
      <feDisplacementMap in="SourceGraphic" in2="grain" scale="4" result="rough" />
      <feColorMatrix in="grain" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -7 4.9" result="gaps" />
      <feComposite in="rough" in2="gaps" operator="in" />
    </filter>
  </svg>
);

const ChalkLine = () => (
  <svg
    aria-hidden
    viewBox="0 0 120 70"
    preserveAspectRatio="none"
    className="absolute -inset-x-[7%] -inset-y-[8%] h-[116%] w-[114%] overflow-visible"
  >
    <path
      d="M4 64C30 50 52 37 74 26S104 10 116 5"
      fill="none"
      stroke="var(--ink)"
      strokeWidth="6"
      strokeLinecap="round"
      filter={`url(#${CHALK})`}
    />
  </svg>
);
