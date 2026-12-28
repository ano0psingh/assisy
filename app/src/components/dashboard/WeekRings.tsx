import { Flame } from 'lucide-react';
import type { DayActivity } from '../../lib/weekActivity';
import { Ring } from '../ui/Ring';

interface WeekRingsProps {
  days: DayActivity[];
  /** Days in a row with something finished. Shown from two days up. */
  streak: number;
  className?: string;
}

export function WeekRings({ days, streak, className = '' }: WeekRingsProps) {
  return (
    <div className={`flex items-center gap-2 lg:gap-4 ${className}`}>
      <ol aria-label="Last seven days" className="flex flex-1 justify-between gap-1 lg:gap-2">
        {days.map((day, index) => {
          const isToday = index === days.length - 1;
          const total = day.done + day.missed;
          const weekday = new Date(`${day.date}T12:00:00`);
          return (
            <li
              key={day.date}
              className={`grid justify-items-center gap-2 text-xs font-semibold ${isToday ? 'text-[var(--ink)]' : 'text-[var(--ink-secondary)]'}`}
            >
              <Ring value={total ? day.done / total : 0} size={40} stroke={5.5} className="w-7 min-[400px]:w-8" />
              <span aria-hidden="true">{weekday.toLocaleDateString(undefined, { weekday: 'narrow' })}</span>
              <span className="sr-only">
                {`${isToday ? 'Today' : weekday.toLocaleDateString(undefined, { weekday: 'long' })}: ${day.done} of ${total} done`}
              </span>
            </li>
          );
        })}
      </ol>
      {streak > 1 && (
        <p className="flex min-h-12 shrink-0 items-center gap-2 rounded-full bg-[var(--action-soft)] px-3 font-bold tabular-nums text-[var(--action)]">
          <Flame size={18} fill="currentColor" aria-hidden="true" />
          {streak}
          <span className="sr-only">days in a row</span>
        </p>
      )}
    </div>
  );
}
