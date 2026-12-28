import { useEffect, useRef, useState } from 'react';
import { Check, MoreHorizontal } from 'lucide-react';
import { Button, IconButton } from '../ui';

export interface NextTaskAction {
  label: string;
  onSelect: () => void;
}

interface NextTaskCardProps {
  title: string;
  /** Plain facts shown on one line, such as the time and length. */
  details: string[];
  /** Set when the task is late, so it is the only thing drawn in red. */
  lateLabel?: string;
  onComplete: () => void;
  onEdit: () => void;
  actions: NextTaskAction[];
}

export function NextTaskCard({ title, details, lateLabel, onComplete, onEdit, actions }: NextTaskCardProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const closeOutside = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMenuOpen(false);
      menuRef.current?.querySelector('button')?.focus();
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [menuOpen]);

  return (
    <article className="flex flex-col gap-4 rounded-2xl bg-[var(--highlight)] p-5 sm:flex-row sm:items-center sm:gap-6 sm:px-6">
      <div className="min-w-0 flex-1">
        <h2 id="next-task-title" className="text-sm font-semibold text-[var(--action)]">Up next</h2>
        <button
          type="button"
          onClick={onEdit}
          aria-label={`Edit "${title}"`}
          className="mt-0.5 text-left text-xl font-semibold leading-snug tracking-[-0.012em] text-[var(--ink)] [overflow-wrap:anywhere] hover:text-[var(--action)]"
        >
          {title}
        </button>
        <p className="mt-1 text-[0.9375rem] tabular-nums text-[var(--ink-secondary)]">
          {lateLabel && <span className="font-semibold text-[var(--danger)]">{lateLabel}</span>}
          {lateLabel && details.length > 0 && ' · '}
          {details.join(' · ')}
        </p>
      </div>

      <div className="flex items-center gap-1">
        <Button variant="primary" icon={Check} onClick={onComplete} className="min-h-11 flex-1 px-5 text-[0.9375rem] sm:flex-none">
          Complete
        </Button>
        <div ref={menuRef} className="relative">
          <IconButton
            type="button"
            icon={MoreHorizontal}
            label={`More actions for "${title}"`}
            title="More actions"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          />
          {menuOpen && (
            <div className="absolute right-0 top-full z-30 mt-1 w-48 rounded-xl border border-[var(--rule)] bg-[var(--surface-raised)] p-1 shadow-[var(--shadow-elevated)]">
              {[{ label: 'Edit', onSelect: onEdit }, ...actions].map((action) => (
                <button
                  key={action.label}
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    action.onSelect();
                  }}
                  className="flex min-h-10 w-full items-center rounded-lg px-3 text-left text-sm text-[var(--ink-secondary)] hover:bg-[var(--state-hover)] hover:text-[var(--ink)]"
                >
                  {action.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
