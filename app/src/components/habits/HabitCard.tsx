import { useState, useRef, useEffect } from 'react';
import type { Habit } from '../../types';
import { Trash2, Plus, Minus, Check, Pencil, MoreHorizontal } from 'lucide-react';
import { hapticLight } from '../../lib/haptics';
import { addLocalDays, getLocalDateString } from '../../lib/dateUtils';
import { SelectionCheckbox } from '../common/SelectionControls';
import { IconButton } from '../ui';
import { Ring } from '../ui/Ring';

interface HabitWithLogs extends Habit {
  logs: { date: string; value: number }[];
}

interface HabitCardProps {
  habit: HabitWithLogs;
  todaysValue: number;
  goalName?: string;
  onLog: (habitId: string, value: number) => void;
  onDelete: (habitId: string) => void;
  onEdit: (habit: HabitWithLogs) => void;
  /** When true the row selects instead of logging progress. */
  selectionMode?: boolean;
  isSelected?: boolean;
  onSelectToggle?: (habitId: string) => void;
}

/** One habit: tick it or count it, with its last seven days alongside. */
export function HabitCard({
  habit,
  todaysValue,
  goalName,
  onLog,
  onDelete,
  onEdit,
  selectionMode = false,
  isSelected = false,
  onSelectToggle,
}: HabitCardProps) {
  const [inputValue, setInputValue] = useState(todaysValue.toString());
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const target = habit.dailyTarget;
  const isTick = habit.trackingType === 'boolean';
  const unit = habit.trackingType === 'duration' ? ' min' : '';
  const metTarget = (value: number) => (target ? value >= target : value > 0);
  const isCompleted = metTarget(todaysValue);

  const week = Array.from({ length: 7 }, (_, index) => {
    const day = addLocalDays(new Date(), index - 6);
    const date = getLocalDateString(day);
    const value = index === 6 ? todaysValue : habit.logs.find((log) => log.date === date)?.value ?? 0;
    return { date, letter: day.toLocaleDateString(undefined, { weekday: 'narrow' }), done: metTarget(value) };
  });

  const details = [
    habit.streakCount > 0 && `${habit.streakCount} ${habit.streakCount === 1 ? 'day' : 'days'} in a row`,
    goalName,
  ].filter(Boolean).join(' · ');

  useEffect(() => {
    setInputValue(todaysValue.toString());
  }, [todaysValue]);

  useEffect(() => {
    if (!menuOpen) return;
    const handleClick = (event: PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    document.addEventListener('pointerdown', handleClick);
    return () => document.removeEventListener('pointerdown', handleClick);
  }, [menuOpen]);

  const log = (value: number) => {
    hapticLight();
    setInputValue(value.toString());
    onLog(habit.id, value);
  };

  const handleInputChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setInputValue(event.target.value);
    const value = parseInt(event.target.value) || 0;
    if (value >= 0) onLog(habit.id, value);
  };

  const label = (
    <span className="min-w-0 text-left">
      <span className={`block text-[1.0625rem] font-semibold leading-snug ${isCompleted ? 'text-[var(--ink-muted)]' : 'text-[var(--ink)]'}`}>
        {habit.name}
      </span>
      {details && <span className="mt-1 block text-sm text-[var(--ink-muted)]">{details}</span>}
    </span>
  );

  return (
    <li
      data-focus-id={habit.id}
      onClick={selectionMode ? () => onSelectToggle?.(habit.id) : undefined}
      className={`relative flex flex-wrap items-center gap-x-4 gap-y-3 border-b border-[var(--rule)] py-4 last:border-b-0 ${
        selectionMode ? 'cursor-pointer' : ''
      } ${menuOpen ? 'z-20' : ''}`}
    >
      {selectionMode ? (
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <SelectionCheckbox
            selected={isSelected}
            onToggle={() => onSelectToggle?.(habit.id)}
            label={`Select "${habit.name}"`}
            className="-ml-3"
          />
          {label}
        </div>
      ) : isTick ? (
        <button
          type="button"
          onClick={() => log(todaysValue > 0 ? 0 : 1)}
          aria-pressed={isCompleted}
          className="group flex min-h-12 min-w-0 flex-1 basis-40 items-center gap-4"
        >
          <span
            className={`task-check flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-[2.5px] ${
              isCompleted
                ? 'task-check--done border-[var(--fill)] bg-[var(--fill)] text-[var(--fill-ink)]'
                : 'border-[var(--control-rule)] text-transparent group-hover:border-[var(--action)]'
            }`}
          >
            <Check size={17} strokeWidth={4} aria-hidden="true" />
          </span>
          {label}
        </button>
      ) : (
        <div className="flex min-h-12 min-w-0 flex-1 basis-40 items-center gap-4">
          <Ring value={target ? todaysValue / target : Number(todaysValue > 0)} size={32} stroke={5.5} className="w-8 shrink-0" />
          {label}
        </div>
      )}

      {!isTick && !selectionMode && (
        <div className="flex shrink-0 items-center rounded-full bg-[var(--surface-subtle)]">
          <button
            type="button"
            onClick={() => log(Math.max(0, todaysValue - 1))}
            aria-label={`Decrease ${habit.name}`}
            className="flex h-12 w-12 items-center justify-center rounded-full hover:bg-[var(--surface-inset)]"
          >
            <Minus size={17} strokeWidth={2.75} aria-hidden="true" />
          </button>
          <input
            type="number"
            value={inputValue}
            onChange={handleInputChange}
            aria-label={`${habit.name} progress today`}
            className="h-12 w-10 rounded-md bg-transparent text-center font-bold tabular-nums text-[var(--ink)] [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
            min="0"
          />
          <span className="whitespace-nowrap pr-1 text-sm font-semibold text-[var(--ink-muted)]">
            {target ? `of ${target}${unit}` : unit}
          </span>
          <button
            type="button"
            onClick={() => log(todaysValue + 1)}
            aria-label={`Increase ${habit.name}`}
            className="flex h-12 w-12 items-center justify-center rounded-full text-[var(--action)] hover:bg-[var(--surface-inset)]"
          >
            <Plus size={17} strokeWidth={2.75} aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="order-last flex w-full justify-between gap-2 pl-12 pr-3 sm:order-none sm:w-auto sm:justify-start sm:p-0">
        {week.map((day) => (
          <span key={day.date} className="grid justify-items-center gap-2 text-xs font-semibold text-[var(--ink-muted)]" aria-hidden="true">
            <span className="hidden sm:block">{day.letter}</span>
            <span className="day-dot" data-done={day.done} />
          </span>
        ))}
        <span className="sr-only">{`Done on ${week.filter((day) => day.done).length} of the last 7 days`}</span>
      </div>

      {!selectionMode && (
        <div className="relative -mr-2 shrink-0" ref={menuRef}>
          <IconButton
            icon={MoreHorizontal}
            onClick={() => setMenuOpen(!menuOpen)}
            label={`More actions for ${habit.name}`}
            aria-expanded={menuOpen}
            aria-haspopup="true"
          />
          {menuOpen && (
            <div className="absolute right-0 top-full z-50 mt-1 min-w-40 rounded-lg bg-[var(--surface-raised)] p-2 shadow-[var(--shadow-elevated)]">
              <button
                type="button"
                onClick={() => { onEdit(habit); setMenuOpen(false); }}
                className="flex min-h-12 w-full items-center gap-2 rounded-md px-3 text-sm font-semibold hover:bg-[var(--state-hover)]"
              >
                <Pencil size={15} aria-hidden="true" /> Edit
              </button>
              <button
                type="button"
                onClick={() => { onDelete(habit.id); setMenuOpen(false); }}
                className="flex min-h-12 w-full items-center gap-2 rounded-md px-3 text-sm font-semibold text-[var(--danger)] hover:bg-[var(--danger-soft)]"
              >
                <Trash2 size={15} aria-hidden="true" /> Delete
              </button>
            </div>
          )}
        </div>
      )}
    </li>
  );
}
