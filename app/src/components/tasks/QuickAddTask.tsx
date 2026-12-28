import { useState } from 'react';
import { Plus } from 'lucide-react';
import { QuickCapture } from './QuickCapture';

export function QuickAddTask() {
  const [isOpen, setIsOpen] = useState(false);
  return (
    <QuickCapture
      open={isOpen}
      onClose={() => setIsOpen(false)}
      anchorClassName="relative hidden md:block [&_[role=dialog]]:left-0 [&_[role=dialog]]:top-full [&_[role=dialog]]:mt-2"
    >
      <button
        type="button"
        onClick={() => setIsOpen(true)}
        className="flex min-h-12 w-full items-center justify-center gap-4 rounded-[var(--radius-md)] glass px-3 font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--surface-inset)] lg:justify-start"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
      >
        <Plus size={21} strokeWidth={2.6} aria-hidden="true" />
        <span className="sr-only lg:not-sr-only">Add</span>
      </button>
    </QuickCapture>
  );
}
