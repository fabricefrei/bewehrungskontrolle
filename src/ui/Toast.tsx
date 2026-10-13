import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';

type ToastFn = (text: string, undo?: () => void) => void;
const Ctx = createContext<ToastFn>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [t, setT] = useState<{ text: string; undo?: () => void } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const toast = useCallback<ToastFn>((text, undo) => {
    window.clearTimeout(timer.current);
    setT({ text, undo });
    timer.current = window.setTimeout(() => setT(null), undo ? 6000 : 3000);
  }, []);
  return (
    <Ctx.Provider value={toast}>
      {children}
      {t && (
        <div className="toast" role="status">
          <span>{t.text}</span>
          {t.undo && (
            <button
              onClick={() => {
                t.undo?.();
                setT(null);
              }}
            >
              Rückgängig
            </button>
          )}
        </div>
      )}
    </Ctx.Provider>
  );
}

export const useToast = () => useContext(Ctx);
