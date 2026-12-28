import { useState, type FormEvent, type RefObject } from 'react';
import { Plus } from 'lucide-react';

interface TodayAddBarProps {
  inputRef: RefObject<HTMLInputElement | null>;
  onAdd: (title: string) => void;
}

/** Type and press Enter. On phones it stays docked above the navigation. */
export function TodayAddBar({ inputRef, onAdd }: TodayAddBarProps) {
  const [title, setTitle] = useState('');
  const ready = title.trim().length > 0;

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!ready) {
      inputRef.current?.focus();
      return;
    }
    onAdd(title.trim());
    setTitle('');
  };

  return (
    <form onSubmit={handleSubmit} className="add-bar add-bar--docked glass today-add">
      <Plus size={24} strokeWidth={3} className="shrink-0 text-[var(--action)]" aria-hidden="true" />
      <input
        ref={inputRef}
        value={title}
        onChange={(event) => setTitle(event.target.value)}
        placeholder="Add a task for today"
        aria-label="Add a task for today"
        autoComplete="off"
        enterKeyHint="done"
      />
      <button
        type="submit"
        aria-label="Add to Today"
        className={`h-12 shrink-0 rounded-full px-6 font-bold transition-colors ${
          ready ? 'bg-[var(--fill)] text-[var(--fill-ink)]' : 'bg-[var(--surface-inset)] text-[var(--ink)]'
        }`}
      >
        Add
      </button>
    </form>
  );
}
