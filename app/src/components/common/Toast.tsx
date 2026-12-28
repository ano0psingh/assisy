import { useState, useCallback, useEffect, useRef, createContext, useContext, type ReactNode } from 'react';
import { CheckCircle2, AlertCircle, Info, X, Undo2 } from 'lucide-react';
import { hapticLight } from '../../lib/haptics';

type ToastType = 'success' | 'error' | 'info' | 'undo';

interface ToastItem {
  id: string;
  message: string;
  type: ToastType;
  action?: { label: string; onClick: () => void };
  duration: number;
}

interface ToastContextType {
  toast: (opts: { message: string; type?: ToastType; action?: { label: string; onClick: () => void }; duration?: number }) => void;
  dismiss: (id: string) => void;
}

const ToastContext = createContext<ToastContextType | null>(null);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}

const ICONS: Record<ToastType, typeof CheckCircle2> = {
  success: CheckCircle2,
  error: AlertCircle,
  info: Info,
  undo: Undo2,
};

function ToastCard({ item, onDismiss }: { item: ToastItem; onDismiss: (id: string) => void }) {
  const [exiting, setExiting] = useState(false);
  const [dragX, setDragX] = useState(0);
  const startX = useRef(0);
  const dragging = useRef(false);

  const handleDismiss = useCallback(() => {
    setExiting(true);
    setTimeout(() => onDismiss(item.id), 200);
  }, [item.id, onDismiss]);

  useEffect(() => {
    const timer = setTimeout(handleDismiss, item.duration);
    return () => clearTimeout(timer);
  }, [item.duration, handleDismiss]);

  const onTouchStart = (e: React.TouchEvent) => {
    startX.current = e.touches[0].clientX;
    dragging.current = true;
  };
  const onTouchMove = (e: React.TouchEvent) => {
    if (!dragging.current) return;
    setDragX(e.touches[0].clientX - startX.current);
  };
  const onTouchEnd = () => {
    dragging.current = false;
    if (Math.abs(dragX) > 80) {
      handleDismiss();
    } else {
      setDragX(0);
    }
  };

  const Icon = ICONS[item.type];
  const iconColor = item.type === 'error' ? 'text-[var(--danger)]' : 'text-[var(--action)]';

  return (
    <div
      className={`flex items-center gap-3 rounded-full bg-[var(--surface-raised)] py-2 pl-6 pr-2 font-semibold text-[var(--ink)] shadow-[var(--shadow-elevated)] ${exiting ? 'opacity-0' : ''}`}
      style={{
        transform: `translateX(${dragX}px)${exiting ? ' translateY(8px) scale(0.95)' : ''}`,
        opacity: Math.max(0, 1 - Math.abs(dragX) / 150),
        transition: dragging.current ? 'none' : 'all 0.2s ease',
      }}
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
    >
      <Icon size={19} className={`flex-shrink-0 ${iconColor}`} />
      <span className="min-w-0 flex-1 text-[0.9375rem]">{item.message}</span>
      {item.action && (
        <button
          onClick={() => { item.action!.onClick(); handleDismiss(); }}
          className="min-h-10 flex-shrink-0 rounded-full bg-[var(--surface-inset)] px-4 font-bold"
        >
          {item.action.label}
        </button>
      )}
      <button
        aria-label="Dismiss notification"
        onClick={handleDismiss}
        className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full text-[var(--ink-muted)] hover:text-[var(--ink)]"
      >
        <X size={17} />
      </button>
    </div>
  );
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  }, []);

  const toast = useCallback(({ message, type = 'info', action, duration = 3000 }: {
    message: string; type?: ToastType; action?: { label: string; onClick: () => void }; duration?: number;
  }) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    hapticLight();
    setToasts(prev => {
      const next = [...prev, { id, message, type, action, duration }];
      return next.length > 3 ? next.slice(-3) : next;
    });
  }, []);

  return (
    <ToastContext.Provider value={{ toast, dismiss }}>
      {children}
      {toasts.length > 0 && (
        <div className="toast-dock flex w-[calc(100%-1.5rem)] max-w-sm flex-col gap-2">
          {toasts.map(item => (
            <div key={item.id} className="animate-slide-up">
              <ToastCard item={item} onDismiss={dismiss} />
            </div>
          ))}
        </div>
      )}
    </ToastContext.Provider>
  );
}
