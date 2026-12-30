import { useCallback, useRef, type MouseEvent } from 'react';

/** The browser counts clicks that follow each other quickly. Enter and a click from code count as none. */
const isRepeat = (e: MouseEvent) => e.detail > 1;

/** For the button that submits a form: the second click of a double click does nothing. */
export const ignoreRepeat = (e: MouseEvent) => {
  if (isRepeat(e)) e.preventDefault();
};

/** Runs one save at a time and passes over the second click of a double click, so nothing is stored twice. */
export function useOnce() {
  const busy = useRef(false);
  return useCallback(async (save: () => Promise<unknown>, click?: MouseEvent) => {
    if (busy.current || (click && isRepeat(click))) return;
    busy.current = true;
    try {
      await save();
    } finally {
      busy.current = false;
    }
  }, []);
}
