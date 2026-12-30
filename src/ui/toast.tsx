import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

interface Toast {
  id: number;
  text: string;
  undo?: () => void;
}
type Show = (text: string, undo?: () => void) => void;

const ToastContext = createContext<Show>(() => undefined);
const UNDO_MS = 6000;
const NOTICE_MS = 2500;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast>();
  const show = useCallback<Show>((text, undo) => setToast({ id: Date.now(), text, undo }), []);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(undefined), toast.undo ? UNDO_MS : NOTICE_MS);
    return () => clearTimeout(timer);
  }, [toast]);
  const value = useMemo(() => show, [show]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        role="status"
        className="pointer-events-none fixed bottom-(--bottom) left-(--left) right-0 z-50 flex justify-center p-5"
      >
        {toast && (
          <div className="pop pointer-events-auto flex min-h-12 items-center gap-2 rounded-full bg-ink px-5 font-medium text-bg shadow-float">
            <span>{toast.text}</span>
            {toast.undo && (
              <button
                type="button"
                className="-mr-3 min-h-9 rounded-full bg-bg px-4 font-semibold text-ink transition active:scale-95"
                onClick={() => {
                  toast.undo?.();
                  setToast(undefined);
                }}
              >
                Undo
              </button>
            )}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
