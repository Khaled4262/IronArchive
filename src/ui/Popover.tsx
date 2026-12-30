import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { cx } from './components';

const GAP = 8;

/**
 * A button and the panel it opens. The panel is in the browser's top layer, so no scrolling box or dialog
 * can cut it off. The browser closes it on Esc or a press outside, and gives the focus back.
 */
export function Popover({
  id,
  label,
  className,
  button,
  children,
}: {
  /** Of the button, for its label. */
  id?: string;
  /** What the panel is for. */
  label: string;
  /** Of the button. */
  className?: string;
  button: ReactNode;
  children: (close: () => void) => ReactNode;
}) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const place = () => {
      const [at, box] = [anchor.current?.getBoundingClientRect(), panel.current];
      if (!at || !box) return;
      const { offsetWidth: width, offsetHeight: height } = box;
      const [right, bottom] = [document.documentElement.clientWidth - GAP, window.innerHeight - GAP];
      const below = at.bottom + GAP;
      const above = at.top - GAP - height;
      const top = below + height <= bottom ? below : above >= GAP ? above : bottom - height;
      box.style.left = `${Math.max(GAP, Math.min(at.left, right - width))}px`;
      box.style.top = `${Math.max(GAP, top)}px`;
      box.style.visibility = 'visible';
    };
    place();
    panel.current?.querySelector<HTMLElement>('[data-first]')?.focus({ preventScroll: true });
    window.addEventListener('resize', place);
    document.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      document.removeEventListener('scroll', place, true);
    };
  }, [open]);

  const close = () => panel.current?.hidePopover();

  return (
    <>
      <button
        ref={anchor}
        id={id}
        type="button"
        popoverTarget={panelId}
        aria-haspopup="dialog"
        aria-expanded={open}
        className={cx('transition duration-150', className)}
      >
        {button}
      </button>
      <div
        ref={panel}
        id={panelId}
        popover="auto"
        role="dialog"
        aria-label={label}
        style={{ visibility: 'hidden' }}
        className="pop fixed inset-auto m-0 lifted rounded-3xl p-3"
        onToggle={(e) => {
          const now = e.newState === 'open';
          if (!now) e.currentTarget.style.visibility = 'hidden';
          setOpen(now);
        }}
      >
        {/* eslint-disable-next-line react-hooks/refs -- only read when something is picked */}
        {open && children(close)}
      </div>
    </>
  );
}
