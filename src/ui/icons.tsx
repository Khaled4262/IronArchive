/** One family: a 24 grid, one stroke width, in the color of the text around it. */
const PATHS = {
  home: 'M4 11.2 12 4.5l8 6.7M6 9.7V19.5h12V9.7M10 19.5V14h4v5.5',
  weight: 'M12 4a2 2 0 1 0 .01 0M5 9.5h14M9 9.5V14l-1.5 6M15 9.5V14l1.5 6M9 14h6',
  measure: 'M3 8.5h18v7H3ZM6.6 8.5v3M10.2 8.5v4M13.8 8.5v3M17.4 8.5v4',
  sessions: 'M8.5 6.5H20M8.5 12H20M8.5 17.5H20M4.2 6.5h.01M4.2 12h.01M4.2 17.5h.01',
  // A barbell with three plates on each side.
  exercises: 'M1 12h2M9 12h6M21 12h2M3.4 6v12M6.3 6v12M9.2 6v12M14.8 6v12M17.7 6v12M20.6 6v12',
  recap: 'M5 20v-6M12 20V4M19 20V9.5',
  import: 'M12 4v10.5M7.8 10.5 12 14.7l4.2-4.2M4.5 15.5v2A2.5 2.5 0 0 0 7 20h10a2.5 2.5 0 0 0 2.5-2.5v-2',
  export: 'M12 14.7V4.2M7.8 8.2 12 4l4.2 4.2M4.5 15.5v2A2.5 2.5 0 0 0 7 20h10a2.5 2.5 0 0 0 2.5-2.5v-2',
  settings:
    'M4 7.5h8.5M17.5 7.5H20M4 16.5h2.5M11.5 16.5H20M15 5a2.5 2.5 0 1 0 .01 0M9 14a2.5 2.5 0 1 0 .01 0',
  search: 'M11 4.5a6.5 6.5 0 1 0 .01 0M15.8 15.8 20 20',
  calendar:
    'M6.5 5.5h11A2.5 2.5 0 0 1 20 8v9.5a2.5 2.5 0 0 1-2.5 2.5h-11A2.5 2.5 0 0 1 4 17.5V8a2.5 2.5 0 0 1 2.5-2.5ZM4 10.5h16M8.5 3.5v4M15.5 3.5v4',
  body: 'M12 3.5a2.2 2.2 0 1 0 .01 0M6 10.5c2-1.3 4-1.8 6-1.8s4 .5 6 1.8M9 9.3V21M15 9.3V21M9 15h6',
  left: 'M14.5 5.5 8 12l6.5 6.5',
  right: 'M9.5 5.5 16 12l-6.5 6.5',
  down: 'M5.5 9.5 12 16l6.5-6.5',
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  close: 'M6 6l12 12M18 6 6 18',
  check: 'M5 12.5l4.5 4.5L19 7.5',
  file: 'M7 3.5h6.5L18.5 8.5V18a2.5 2.5 0 0 1-2.5 2.5H7A2.5 2.5 0 0 1 4.5 18V6A2.5 2.5 0 0 1 7 3.5ZM13.5 3.5v5h5',
} as const;
export type IconName = keyof typeof PATHS;

export const Icon = ({
  name,
  size = 20,
  className,
}: {
  name: IconName;
  size?: number;
  className?: string;
}) => (
  <svg
    aria-hidden
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.75}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={`shrink-0 ${className ?? ''}`}
  >
    <path d={PATHS[name]} />
  </svg>
);
