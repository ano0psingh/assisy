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
        className="btn-primary flex min-h-10 w-full items-center justify-center gap-2 rounded-[var(--radius-md)] text-[0.9375rem] font-semibold"
        aria-haspopup="dialog"
        aria-expanded={isOpen}
      >
        <Plus size={18} aria-hidden="true" />
        <span className="sr-only lg:not-sr-only">Add</span>
      </button>
    </QuickCapture>
  );
}
