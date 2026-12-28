import type { ProjectTask, Task } from '../types';
import { addLocalDays, getLocalDateString, getScheduledDate } from './dateUtils';
import { isRecurrenceDate } from './recurrence';

export interface DayActivity {
  /** YYYY-MM-DD */
  date: string;
  done: number;
  /** Planned for that day and still not finished. */
  missed: number;
}

/** What was finished, and what was planned but is not finished, on each date. */
export function getDayActivity(tasks: Task[], projectTasks: ProjectTask[], dates: string[]): DayActivity[] {
  const days = new Map<string, DayActivity>(dates.map((date) => [date, { date, done: 0, missed: 0 }]));

  for (const task of tasks) {
    if (task.isRecurring) {
      const log = new Set(task.completionLog ?? []);
      for (const day of days.values()) {
        if (log.has(day.date)) day.done += 1;
        else if (isRecurrenceDate(day.date, task)) day.missed += 1;
      }
      continue;
    }
    if (task.status === 'Completed') {
      const day = task.completedAt && days.get(getLocalDateString(new Date(task.completedAt)));
      if (day) day.done += 1;
      continue;
    }
    const planned = days.get(getScheduledDate(task) ?? '');
    if (planned) planned.missed += 1;
  }

  for (const task of projectTasks) {
    if (task.status === 'Done') {
      const day = task.completedAt && days.get(getLocalDateString(new Date(task.completedAt)));
      if (day) day.done += 1;
      continue;
    }
    const planned = days.get(getScheduledDate(task) ?? '');
    if (planned) planned.missed += 1;
  }

  return [...days.values()];
}

/** The last seven days, today last. */
export function getWeekActivity(tasks: Task[], projectTasks: ProjectTask[], now = new Date()): DayActivity[] {
  const dates = Array.from({ length: 7 }, (_, index) => getLocalDateString(addLocalDays(now, index - 6)));
  return getDayActivity(tasks, projectTasks, dates);
}
