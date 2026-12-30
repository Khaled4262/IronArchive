import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { Icon, type IconName } from './icons';

export const cx = (...parts: (string | false | undefined)[]) => parts.filter(Boolean).join(' ');

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  look?: 'primary' | 'plain' | 'quiet' | 'danger';
};
const LOOKS = {
  primary: 'bg-accent font-semibold text-on-accent hover:brightness-110',
  plain: 'bg-raised font-medium text-ink hover:bg-press',
  quiet: 'font-medium text-soft hover:bg-raised hover:text-ink',
  danger: 'bg-bad-fill font-medium text-bad hover:brightness-110',
};
/** Every button is a pill that gives a little when it is pressed. */
const PILL =
  'inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 transition duration-150 active:scale-[0.97]';

export const Button = ({ look = 'plain', className, ...rest }: ButtonProps) => (
  <button
    type="button"
    className={cx(
      PILL,
      'disabled:pointer-events-none disabled:bg-raised disabled:text-off',
      LOOKS[look],
      className,
    )}
    {...rest}
  />
);

/** A round button with only an icon. `label` says what it does. */
export const IconButton = ({
  icon,
  label,
  className,
  size,
  ...rest
}: Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children'> & {
  icon: IconName;
  label: string;
  size?: number;
}) => (
  <button
    type="button"
    aria-label={label}
    className={cx(
      'inline-flex size-11 shrink-0 items-center justify-center rounded-full text-soft transition duration-150 hover:bg-raised hover:text-ink active:scale-90 disabled:pointer-events-none disabled:opacity-30',
      className,
    )}
    {...rest}
  >
    <Icon name={icon} size={size} />
  </button>
);

const HOLD_MS = 1000;

/** The key may still be down when a hold ends. Its repeats must not press what gets the focus next. */
function ignoreHeldKey() {
  const ignore = (e: KeyboardEvent) => e.repeat && e.preventDefault();
  document.addEventListener('keydown', ignore, true);
  document.addEventListener('keyup', () => document.removeEventListener('keydown', ignore, true), {
    once: true,
  });
}

/** For what cannot be undone. Works by mouse, touch, Enter and Space, and letting go early does nothing. */
export function HoldButton({
  children,
  className,
  onDone,
}: {
  children: ReactNode;
  className?: string;
  onDone: () => void;
}) {
  const [holding, setHolding] = useState(false);
  const timer = useRef<number>(undefined);
  const stop = () => {
    clearTimeout(timer.current);
    timer.current = undefined;
    setHolding(false);
  };
  const start = () => {
    if (timer.current) return;
    setHolding(true);
    timer.current = window.setTimeout(() => {
      stop();
      ignoreHeldKey();
      onDone();
    }, HOLD_MS);
  };
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <button
      type="button"
      className={cx(PILL, 'relative touch-none select-none overflow-hidden', LOOKS.danger, className)}
      onPointerDown={(e) => e.button === 0 && start()}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onContextMenu={(e) => e.preventDefault()}
      onKeyDown={(e) => {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        e.preventDefault();
        if (!e.repeat) start();
      }}
      onKeyUp={stop}
      onBlur={stop}
    >
      <span
        aria-hidden
        className="absolute inset-0 origin-left bg-bad/35 ease-linear"
        style={{
          transform: `scaleX(${holding ? 1 : 0})`,
          transition: holding ? `transform ${HOLD_MS}ms` : 'none',
        }}
      />
      <span className="relative">{children}</span>
    </button>
  );
}

export const LinkButton = ({
  to,
  children,
  look = 'plain',
}: {
  to: string;
  children: ReactNode;
  look?: ButtonProps['look'];
}) => (
  <Link to={to} className={cx(PILL, LOOKS[look])}>
    {children}
  </Link>
);

/** Splits "295 kg × 5" so the numbers are loud and the units quiet. */
export const Num = ({ children }: { children: string }) => (
  <>
    {children.split(/(\d[\d.,]*)/).map((part, i) =>
      i % 2 ? (
        part
      ) : (
        <span key={i} className="whitespace-pre text-[length:var(--unit,0.62em)] font-medium text-soft">
          {part}
        </span>
      ),
    )}
  </>
);

export function Page({
  title,
  note,
  back,
  action,
  narrow,
  children,
}: {
  /** Left out where the page itself starts with it. */
  title?: string;
  note?: ReactNode;
  back?: { to: string; name: string };
  action?: ReactNode;
  /** For forms, where long lines and wide fields read badly. */
  narrow?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="@container mx-auto w-full max-w-7xl px-4 pb-28 pt-6 sm:px-8 md:pt-9">
      <header
        className={cx(
          title ? 'mb-6 md:mb-8' : 'mb-4 flex items-center justify-between',
          narrow && 'max-w-3xl',
        )}
      >
        {back && (
          <Link
            to={back.to}
            className="-ml-2 mb-1 inline-flex min-h-10 items-center gap-1 rounded-full pl-1 pr-3 text-soft hover:bg-raised hover:text-ink"
          >
            <Icon name="left" size={18} />
            {back.name}
          </Link>
        )}
        {title ? (
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <div className="min-w-0">
              <h1 className="text-4xl font-semibold tracking-tight md:text-5xl">{title}</h1>
              {note && <p className="mt-1.5 text-lg text-soft">{note}</p>}
            </div>
            {action}
          </div>
        ) : (
          action
        )}
      </header>
      <div className={cx('space-y-5', narrow && 'max-w-3xl')}>{children}</div>
    </div>
  );
}

/** What belongs together lies on one card. */
export const Card = ({
  title,
  action,
  className,
  children,
  flush,
  ...rest
}: {
  title?: ReactNode;
  action?: ReactNode;
  className?: string;
  children: ReactNode;
  /** For lists, whose rows reach the edges. */
  flush?: boolean;
  'aria-label'?: string;
}) => (
  <section
    className={cx('min-w-0 overflow-hidden rounded-3xl bg-card', !flush && 'p-5 sm:p-6', className)}
    {...rest}
  >
    {title && (
      <div
        className={cx(
          'flex min-h-8 flex-wrap items-center justify-between gap-x-4 gap-y-2',
          flush ? 'px-5 pb-2 pt-5 sm:px-6' : 'mb-4',
        )}
      >
        <h2 className="text-lg font-semibold">{title}</h2>
        {action}
      </div>
    )}
    {children}
  </section>
);

/** A row of a list on a `flush` card. The line between rows starts where the text does. */
export const ROW =
  'relative flex min-h-14 w-full items-center gap-4 px-5 py-3 text-left transition-colors sm:px-6 before:absolute before:inset-x-5 before:top-0 before:h-px before:bg-line sm:before:inset-x-6 [li:first-child>&]:before:hidden';
export const ROW_LINK = cx(ROW, 'hover:bg-raised hover:before:opacity-0 focus-visible:-outline-offset-2');

export const TEXT_LINK =
  'inline-flex min-h-9 items-center gap-1 rounded-full px-3 -mx-3 text-soft hover:bg-raised hover:text-ink';

/** Stays at the bottom of the window, next to the side bar. */
export const Dock = ({ label, children }: { label: string; children: ReactNode }) =>
  createPortal(
    <section
      aria-label={label}
      className="pointer-events-none fixed bottom-(--bottom) left-(--left) right-0 z-30 p-3 sm:p-5"
    >
      <div className="pop pointer-events-auto mx-auto max-h-[80dvh] max-w-5xl overflow-y-auto lifted rounded-3xl p-3 sm:p-4">
        {children}
      </div>
    </section>,
    document.body,
  );

export const Empty = ({ children }: { children: ReactNode }) => <p className="py-2 text-soft">{children}</p>;

export const Stat = ({ label, value, note }: { label: string; value: ReactNode; note?: ReactNode }) => (
  <div>
    <dt className="text-sm text-soft">{label}</dt>
    <dd className="big mt-1.5 text-4xl sm:text-5xl">
      {typeof value === 'string' ? <Num>{value}</Num> : value}
    </dd>
    {note && <dd className="mt-1 text-sm text-soft">{note}</dd>}
  </div>
);

export const INPUT =
  'min-h-12 w-full rounded-2xl bg-raised px-4 text-ink transition-colors hover:bg-press focus:bg-press focus:outline-2 focus:outline-offset-0 focus:outline-ink';
export const AREA = cx(INPUT, 'block py-3 leading-relaxed');

export function Field({
  label,
  children,
  hint,
}: {
  label: string;
  children: (id: string) => ReactNode;
  hint?: string;
}) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm text-soft">
        {label}
      </label>
      {children(id)}
      {hint && <p className="mt-1.5 text-sm text-soft">{hint}</p>}
    </div>
  );
}

interface TextFieldProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  hint?: string;
  placeholder?: string;
}
export const TextField = ({ label, value, onChange, type = 'text', hint, ...rest }: TextFieldProps) => (
  <Field label={label} hint={hint}>
    {(id) => (
      <input
        id={id}
        type={type}
        className={INPUT}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        {...rest}
      />
    )}
  </Field>
);

const numberIn = (text: string): number | undefined => {
  const value = Number(text.replace(',', '.').trim());
  return text.trim() === '' || !Number.isFinite(value) ? undefined : value;
};

interface NumberInputProps {
  label: string;
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  className?: string;
  id?: string;
  placeholder?: string;
  /** Arrow up gives 1, arrow down -1. */
  onStep?: (by: 1 | -1) => void;
}

/** Keeps what is being typed ("82.") while passing on every readable value. */
export function NumberInput({ label, value, onChange, className, onStep, ...rest }: NumberInputProps) {
  const [draft, setDraft] = useState<string>();
  return (
    <input
      aria-label={rest.id ? undefined : label}
      inputMode="decimal"
      autoComplete="off"
      className={cx(INPUT, className)}
      value={draft ?? value ?? ''}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        const text = e.target.value;
        if (!/^-?\d*[.,]?\d*$/.test(text)) return;
        setDraft(text);
        const next = numberIn(text);
        if (next !== value) onChange(next);
      }}
      onKeyDown={(e) => {
        const by = e.key === 'ArrowUp' ? 1 : e.key === 'ArrowDown' ? -1 : undefined;
        if (!by || !onStep) return;
        e.preventDefault();
        setDraft(undefined);
        onStep(by);
      }}
      onBlur={() => setDraft(undefined)}
      {...rest}
    />
  );
}

/** The label is the placeholder, next to the magnifier. */
export const SearchField = ({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) => (
  <div className="relative min-w-0 flex-1">
    <Icon
      name="search"
      size={18}
      className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-soft"
    />
    <input
      // Not type="search", where Escape empties the field instead of closing what it is in.
      type="text"
      role="searchbox"
      enterKeyHint="search"
      aria-label={label}
      placeholder={label}
      autoComplete="off"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cx(INPUT, 'rounded-full pl-11 pr-11')}
    />
    {value && (
      <IconButton
        icon="close"
        size={16}
        label="Clear search"
        className="absolute right-1 top-1/2 size-9 -translate-y-1/2 hover:bg-raised"
        onClick={() => onChange('')}
      />
    )}
  </div>
);

export const NumberField = ({ hint, ...props }: NumberInputProps & { hint?: string }) => (
  <Field label={props.label} hint={hint}>
    {(id) => <NumberInput {...props} id={id} />}
  </Field>
);

/** Minus, typed value, plus. The arrow keys step too. */
export function Stepper({
  label,
  value,
  step,
  min,
  suffix,
  onChange,
}: Omit<NumberInputProps, 'id'> & { step: number; min?: number; suffix?: ReactNode }) {
  // A second press can come before the first one is stored and back in `value`.
  const latest = useRef(value);
  useEffect(() => {
    latest.current = value;
  }, [value]);
  const move = (by: number) => {
    const next = Math.round(((latest.current ?? 0) + by) * 1000) / 1000;
    latest.current = min === undefined ? next : Math.max(min, next);
    onChange(latest.current);
  };
  const step1 = (icon: IconName, name: string, by: number) => (
    <IconButton
      icon={icon}
      label={`${label} ${name} ${step}`}
      className="text-ink hover:bg-press max-sm:size-9"
      onClick={() => move(by)}
    />
  );
  return (
    <div role="group" aria-label={label} className="min-w-0">
      <div className="mb-1.5 flex min-h-6 items-center justify-between text-sm text-soft">
        <span>{label}</span>
        {suffix}
      </div>
      <div className="flex items-center rounded-2xl bg-raised px-1.5 focus-within:outline-2 focus-within:outline-ink">
        {step1('minus', 'minus', -step)}
        <NumberInput
          label={label}
          value={value}
          onChange={onChange}
          onStep={(by) => move(by * step)}
          className="big h-16 min-w-0 rounded-none bg-transparent px-0 text-center text-3xl hover:bg-transparent focus:bg-transparent focus:outline-none sm:text-5xl"
        />
        {step1('plus', 'plus', step)}
      </div>
    </div>
  );
}

export function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
  wrap,
}: {
  label: string;
  value: T | undefined;
  options: readonly (readonly [T, string])[];
  onChange: (value: T) => void;
  wrap?: boolean;
}) {
  return (
    <div
      role="group"
      aria-label={label}
      className={wrap ? 'flex flex-wrap gap-2' : 'flex rounded-full bg-raised p-1'}
    >
      {options.map(([key, text]) => (
        <button
          key={key}
          type="button"
          aria-pressed={key === value}
          onClick={() => onChange(key)}
          className={cx(
            'min-h-10 min-w-12 whitespace-nowrap rounded-full px-4 transition duration-150 active:scale-[0.97]',
            !wrap && 'grow max-sm:px-2.5',
            key === value
              ? 'bg-ink font-semibold text-bg'
              : cx('text-soft hover:text-ink', wrap && 'bg-raised hover:bg-press'),
          )}
        >
          {text}
        </button>
      ))}
    </div>
  );
}

export const Toggle = ({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string;
  checked: boolean;
  onChange: (on: boolean) => void;
  hint?: string;
}) => (
  <label className="flex min-h-12 items-center justify-between gap-4 py-2">
    <span>
      {label}
      {hint && <span className="block text-sm text-soft">{hint}</span>}
    </span>
    <input
      type="checkbox"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
      role="switch"
      className="relative h-8 w-13 shrink-0 cursor-pointer appearance-none rounded-full bg-off transition-colors duration-200 before:absolute before:left-1 before:top-1 before:size-6 before:rounded-full before:bg-white before:transition-transform before:duration-200 checked:bg-ink checked:before:translate-x-5 checked:before:bg-bg"
    />
  </label>
);

export function Sheet({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    const before = document.activeElement;
    if (dialog && !dialog.open) dialog.showModal();
    return () => {
      dialog?.close();
      if (before instanceof HTMLElement && before.isConnected) before.focus();
    };
  }, []);
  return (
    // Escape is the keyboard's way to do what a click next to it does.
    // eslint-disable-next-line jsx-a11y/click-events-have-key-events, jsx-a11y/no-noninteractive-element-interactions
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === ref.current && onClose()}
      className="pop m-0 mt-auto max-h-[90dvh] w-full max-w-none overflow-y-auto rounded-t-3xl bg-card text-ink shadow-float backdrop:bg-black/60 sm:m-auto sm:max-w-xl sm:rounded-3xl"
    >
      <div className="p-5 sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 id={titleId} className="text-2xl font-semibold tracking-tight">
            {title}
          </h2>
          <IconButton icon="close" label="Close" className="-mr-2" onClick={onClose} />
        </div>
        {children}
      </div>
    </dialog>
  );
}

export function Confirm({
  title,
  text,
  action,
  hold,
  children,
  onYes,
  onClose,
}: {
  title: string;
  text: string;
  /** What the button does. With `hold` it follows "Hold to". */
  action: string;
  /** For what cannot be undone. */
  hold?: boolean;
  /** More to see before deciding. */
  children?: ReactNode;
  onYes: () => void;
  onClose: () => void;
}) {
  return (
    <Sheet title={title} onClose={onClose}>
      <p className="mb-6 text-soft">{text}</p>
      {children}
      <div className="flex gap-2">
        <Button className="flex-1" onClick={onClose}>
          Cancel
        </Button>
        {hold ? (
          <HoldButton className="flex-1" onDone={onYes}>
            Hold to {action}
          </HoldButton>
        ) : (
          <Button look="danger" className="flex-1" onClick={onYes}>
            {action}
          </Button>
        )}
      </div>
    </Sheet>
  );
}

export const Badge = ({
  tone = 'soft',
  children,
}: {
  tone?: 'warn' | 'bad' | 'soft';
  children: ReactNode;
}) => (
  <span
    className={cx(
      'inline-flex min-h-6 items-center gap-1 whitespace-nowrap rounded-full px-2.5 text-xs font-semibold',
      { warn: 'bg-ink text-bg', bad: 'bg-bad-fill text-bad', soft: 'bg-raised text-soft' }[tone],
    )}
  >
    {children}
  </span>
);
