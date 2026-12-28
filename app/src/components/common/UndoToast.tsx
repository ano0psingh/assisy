import { useState, useCallback, createContext, useContext, type ReactNode } from 'react';

type UndoAction = {
  id: string;
  label: string;
  onUndo: () => void;
};

interface UndoContextType {
  pushUndo: (label: string, onUndo: () => void) => void;
}

const UndoContext = createContext<UndoContextType | null>(null);

export function useUndo() {
  const ctx = useContext(UndoContext);
  if (!ctx) throw new Error('useUndo must be used within UndoProvider');
  return ctx;
}

export function UndoProvider({ children }: { children: ReactNode }) {
  const [action, setAction] = useState<UndoAction | null>(null);
  const [timer, setTimer] = useState<ReturnType<typeof setTimeout> | null>(null);

  const dismiss = useCallback(() => {
    setAction(null);
    if (timer) clearTimeout(timer);
  }, [timer]);

  const pushUndo = useCallback((label: string, onUndo: () => void) => {
    if (timer) clearTimeout(timer);
    const id = Date.now().toString();
    setAction({ id, label, onUndo });
    const t = setTimeout(() => setAction(null), 5000);
    setTimer(t);
  }, [timer]);

  const handleUndo = () => {
    if (action) {
      action.onUndo();
      dismiss();
    }
  };

  return (
    <UndoContext.Provider value={{ pushUndo }}>
      {children}

      {/* Toast */}
      {action && (
        <div className="toast-dock animate-slide-up" role="status">
          <div className="flex h-14 max-w-[calc(100vw-1.5rem)] items-center gap-4 rounded-full bg-[var(--ink)] pl-6 pr-2 font-semibold text-[var(--canvas)] shadow-[var(--shadow-elevated)]">
            <span className="min-w-0 truncate">{action.label}</span>
            <button
              type="button"
              onClick={handleUndo}
              className="min-h-10 shrink-0 rounded-full bg-[var(--canvas)] px-6 font-bold text-[var(--ink)]"
            >
              Undo
            </button>
          </div>
        </div>
      )}
    </UndoContext.Provider>
  );
}
