import type { Task } from '../types';
import { addLocalDays, getLocalDateString, getScheduledDate } from './dateUtils';
import { isRecurrenceDate } from './recurrence';

export const TASK_GROUPS = ['Late', 'Today', 'Tomorrow', 'Later', 'No date yet'] as const;
export type TaskGroup = (typeof TASK_GROUPS)[number];

/** Which day heading an unfinished task belongs under. */
export function getTaskGroup(task: Task, now = new Date()): TaskGroup {
  const today = getLocalDateString(now);
  const tomorrow = getLocalDateString(addLocalDays(now, 1));

  if (task.isRecurring) {
    if (isRecurrenceDate(today, task)) return 'Today';
    return isRecurrenceDate(tomorrow, task) ? 'Tomorrow' : 'Later';
  }

  const due = task.dueDate ? getLocalDateString(new Date(task.dueDate)) : undefined;
  const planned = getScheduledDate(task);
  if (due && due < today) return 'Late';

  // A plan that has slipped only counts as late when no due date is still ahead.
  const dates = [planned, due].filter((date): date is string => Boolean(date));
  const next = dates.filter((date) => date >= today).sort()[0];
  if (!next) return dates.length > 0 ? 'Late' : 'No date yet';
  if (next === today) return 'Today';
  return next === tomorrow ? 'Tomorrow' : 'Later';
}

/** Groups in reading order, timed tasks first, otherwise keeping the given order. */
export function groupTasksByDay(tasks: Task[], now = new Date()): { group: TaskGroup; tasks: Task[] }[] {
  const groups = new Map<TaskGroup, Task[]>(TASK_GROUPS.map((group) => [group, []]));
  for (const task of tasks) groups.get(getTaskGroup(task, now))!.push(task);
  return [...groups]
    .filter(([, items]) => items.length > 0)
    .map(([group, items]) => ({
      group,
      tasks: items.sort((a, b) => (a.scheduledTime ?? '99').localeCompare(b.scheduledTime ?? '99')),
    }));
}
