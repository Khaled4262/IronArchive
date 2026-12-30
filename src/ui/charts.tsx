import { useEffect, useRef, useState } from 'react';
import { formatDate, monthName } from '../domain/dates';
import { fmt } from '../domain/units';

export interface Point {
  date: string;
  value: number;
  pr?: boolean;
  /** Shown with the value while pointing at it, such as the reps. */
  note?: string;
}

const time = (date: string) => Date.parse(`${date}T00:00:00Z`);
const LEFT = 4;
const RIGHT = 52;
const TOP = 14;
const BOTTOM = 28;

/** Round axis steps (1, 2, 2.5 or 5 times a power of ten) around the values. */
function niceTicks(low: number, high: number): number[] {
  const rough = Math.max(high - low, 1) / 3;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(1, [1, 2, 2.5, 5, 10].map((n) => n * power).find((n) => n >= rough) ?? rough);
  const ticks = [Math.max(0, Math.floor(low / step) * step)];
  while (ticks.at(-1)! < high) ticks.push(ticks.at(-1)! + step);
  return ticks;
}

/** One measure over time, drawn to the width it is given. */
export function LineGraph({
  title,
  unit,
  points,
  height = 280,
  digits = 1,
}: {
  title: string;
  unit: string;
  points: Point[];
  height?: number;
  digits?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [at, setAt] = useState<number>();
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  if (!points.length) return <p className="py-4 text-soft">No data yet.</p>;
  const values = points.map((p) => p.value);
  const ticks = niceTicks(Math.min(...values), Math.max(...values));
  const [low, high] = [ticks[0], ticks.at(-1)!];
  const [start, end] = [time(points[0].date), time(points.at(-1)!.date)];
  const x = (date: string) =>
    end === start
      ? (LEFT + width - RIGHT) / 2
      : LEFT + 6 + ((width - LEFT - RIGHT - 12) * (time(date) - start)) / (end - start);
  const y = (value: number) =>
    height - BOTTOM - ((height - TOP - BOTTOM) * (value - low)) / Math.max(high - low, 1);
  // Dots that touch hide the line they stand on.
  const crowded = width / points.length < 24;
  const shown = at === undefined ? undefined : points[Math.min(at, points.length - 1)];
  const labels = Math.max(2, Math.min(points.length, Math.floor(width / 130)));
  const dates =
    end === start
      ? [points[0].date]
      : Array.from({ length: labels }, (_, i) =>
          new Date(start + ((end - start) * i) / (labels - 1)).toISOString().slice(0, 10),
        );
  const point = (clientX: number) => {
    const left = box.current?.getBoundingClientRect().left ?? 0;
    const gap = points.map((p) => Math.abs(x(p.date) - (clientX - left)));
    setAt(gap.indexOf(Math.min(...gap)));
  };

  return (
    <figure>
      <figcaption className="flex min-h-7 flex-wrap items-baseline justify-between gap-x-4 text-sm text-soft">
        <span>
          {title}, {unit}
          {points.some((p) => p.pr) && (
            <>
              {' '}
              <span aria-hidden className="ml-3 text-accent">
                ●
              </span>{' '}
              PR
            </>
          )}
        </span>
        <span className="text-ink">
          {shown &&
            `${formatDate(shown.date, true)}: ${fmt(shown.value, digits)} ${unit}${shown.note ? ` ${shown.note}` : ''}`}
        </span>
      </figcaption>
      <div
        ref={box}
        className="touch-pan-y"
        style={{ height }}
        onPointerMove={(e) => point(e.clientX)}
        onPointerDown={(e) => point(e.clientX)}
        onPointerLeave={() => setAt(undefined)}
      >
        {width > 0 && (
          <svg
            width={width}
            height={height}
            role="img"
            aria-label={`${title}: ${fmt(values[0], digits)} ${unit} on ${formatDate(points[0].date)}, ${fmt(values.at(-1)!, digits)} ${unit} on ${formatDate(points.at(-1)!.date)}`}
          >
            {ticks.map((t) => (
              <g key={t}>
                <line x1={LEFT} x2={width - RIGHT} y1={y(t)} y2={y(t)} stroke="var(--line)" />
                <text x={width - RIGHT + 10} y={y(t) + 5} fill="var(--soft)" fontSize={14}>
                  {fmt(t)}
                </text>
              </g>
            ))}
            {dates.map((d, i) => (
              <text
                key={d}
                x={x(d)}
                y={height - 6}
                fill="var(--soft)"
                fontSize={14}
                textAnchor={
                  dates.length === 1
                    ? 'middle'
                    : i === 0
                      ? 'start'
                      : i === dates.length - 1
                        ? 'end'
                        : 'middle'
                }
              >
                {formatDate(d)}
              </text>
            ))}
            {shown && (
              <line
                x1={x(shown.date)}
                x2={x(shown.date)}
                y1={TOP}
                y2={height - BOTTOM}
                stroke="var(--control)"
              />
            )}
            <polyline
              points={points.map((p) => `${x(p.date)},${y(p.value)}`).join(' ')}
              fill="none"
              stroke="var(--ink)"
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {points.map((p, i) => (
              <circle
                key={p.date + i}
                cx={x(p.date)}
                cy={y(p.value)}
                r={p === shown ? 8 : p.pr ? 6 : i === points.length - 1 ? 5 : crowded ? 0 : 4}
                fill={p.pr ? 'var(--accent)' : 'var(--ink)'}
                stroke="var(--card)"
                strokeWidth={2}
              />
            ))}
          </svg>
        )}
      </div>
    </figure>
  );
}

/** The shape of a few values, next to the number itself. The last one has a dot. */
export function Spark({ values, className }: { values: number[]; className?: string }) {
  const [low, high] = [Math.min(...values), Math.max(...values)];
  const x = (i: number) => 4 + (92 * i) / (values.length - 1);
  const y = (v: number) => (high === low ? 20 : 34 - (28 * (v - low)) / (high - low));
  return (
    <svg aria-hidden viewBox="0 0 100 40" className={className}>
      <polyline
        points={values.map((v, i) => `${x(i)},${y(v)}`).join(' ')}
        fill="none"
        stroke="var(--soft)"
        strokeWidth={1.5}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx={x(values.length - 1)} cy={y(values.at(-1)!)} r={3} fill="var(--ink)" />
    </svg>
  );
}

/** Workouts per month, with the ones that were not logged outlined on top. */
export function MonthBars({ months }: { months: { logged: number; placeholders: number }[] }) {
  const top = Math.max(1, ...months.map((m) => m.logged + m.placeholders));
  return (
    <ol className="grid h-64 grid-cols-12 gap-1 sm:gap-3">
      {months.map((m, i) => {
        const total = m.logged + m.placeholders;
        return (
          <li key={i} className="flex flex-col justify-end text-center">
            <span className="big text-2xl">{total || ''}</span>
            <span
              aria-hidden
              className="mb-0.5 rounded-lg ring-2 ring-inset ring-ink"
              style={{ height: `${(m.placeholders / top) * 70}%` }}
              hidden={!m.placeholders}
            />
            <span
              aria-hidden
              className="mt-1.5 rounded-lg bg-ink"
              style={{ height: `${(m.logged / top) * 70}%` }}
            />
            <span className="pt-2 text-sm text-soft">
              <span className="sm:hidden" aria-hidden>
                {monthName(i + 1)[0]}
              </span>
              <span className="max-sm:sr-only">{monthName(i + 1)}</span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}
