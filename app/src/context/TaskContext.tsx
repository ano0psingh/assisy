import { createContext, useContext, useState, useEffect, useCallback, type ReactNode } from 'react';
import type { Task, TaskCategory, Priority, Effort, RecurrencePattern, RecurrenceRule, BulkPatch, ReminderOffsetMinutes } from '../types';
import { LocalStorage } from '../store/localStorage';
import { saveTasks as saveTasksToStore } from '../store/unifiedStore';
import { collectBulkPatches, revertBulkUpdate } from '../lib/bulkUpdate';
import { getTaskXPValue } from '../utils/xpCalculator';
import {
  getLocalDateString,
  isTaskScheduledOn,
  normalizeDurationMinutes,
  normalizeLocalDateString,
  normalizeLocalTime,
  getScheduledDate,
} from '../lib/dateUtils';
import { v4 as uuidv4 } from 'uuid';
import { endRecurrenceBefore, isRecurrenceDate, withRescheduledOccurrence, withSkippedOccurrence } from '../lib/recurrence';
import { useAuth } from './AuthContext';
import { useDataVersion } from './DataVersionContext';

export interface TaskScheduleInput {
  date: string;
  time?: string;
  durationMinutes?: number;
  reminderOffsets?: ReminderOffsetMinutes[];
}

export interface TaskCaptureOptions {
  inbox?: boolean;
  scheduledDate?: string;
  scheduledTime?: string;
  durationMinutes?: number;
  recurrenceRule?: RecurrenceRule;
  dueReminderOffsets?: ReminderOffsetMinutes[];
}

interface TaskContextType {
  tasks: Task[];
  loading: boolean;
  createTask: (
    title: string,
    description?: string,
    category?: TaskCategory,
    priority?: Priority,
    effort?: Effort,
    isRecurring?: boolean,
    recurrencePattern?: RecurrencePattern,
    specificDays?: number[],
    goalId?: string,
    dueDate?: Date,
    monthDay?: number,
    dueTime?: string,
    options?: TaskCaptureOptions
  ) => Task;
  linkTaskToGoal: (taskId: string, goalId: string) => void;
  unlinkTaskFromGoal: (taskId: string) => void;
  getTasksByGoal: (goalId: string) => Task[];
  updateTask: (taskId: string, updates: Partial<Task>) => void;
  /** Applies the same updates to many tasks, returning patches for undo. */
  updateTasks: (taskIds: string[], updates: Partial<Task>) => BulkPatch<Task>[];
  /** Puts back the field values captured by {@link updateTasks}. */
  revertTasks: (patches: BulkPatch<Task>[]) => void;
  deleteTask: (taskId: string) => void;
  /** Deletes many tasks at once and returns the removed rows so they can be restored. */
  deleteTasks: (taskIds: string[]) => Task[];
  /** Re-inserts tasks exactly as they were, preserving ids, streaks and completion state. */
  restoreTasks: (tasksToRestore: Task[]) => void;
  completeTask: (taskId: string) => void;
  uncompleteTask: (taskId: string) => void;
  getTodaysTasks: () => Task[];
  carryForwardTasks: () => void;
  getTasksByCategory: (category: TaskCategory) => Task[];
  getTasksByStatus: (status: Task['status']) => Task[];
  getTotalXP: () => number;
  addToToday: (taskId: string) => void;
  removeFromToday: (taskId: string) => void;
  scheduleTask: (taskId: string, schedule: TaskScheduleInput) => void;
  unscheduleTask: (taskId: string) => void;
  setTaskInbox: (taskId: string, inbox: boolean) => void;
  getSuggestedTasks: () => Task[];
  hasSeenPlanYourDay: () => boolean;
  markPlanYourDaySeen: () => void;
  skipOccurrence: (taskId: string, date?: string) => void;
  rescheduleOccurrence: (taskId: string, date: string, rescheduledDate: string) => void;
  endRecurringFrom: (taskId: string, date: string) => void;
  pauseRecurring: (taskId: string, days: number) => void;
  resumeRecurring: (taskId: string) => void;
}

const TaskContext = createContext<TaskContextType | null>(null);

// Helper function to update a task in the array
const updateTaskInArray = (tasks: Task[], taskId: string, updates: Partial<Task>): Task[] => {
  return tasks.map(task => {
    if (task.id === taskId) {
      const updatedTask = { ...task, ...updates };
      if ('priority' in updates || 'effort' in updates || 'category' in updates) {
        updatedTask.xpValue = getTaskXPValue(updatedTask);
      }
      return updatedTask;
    }
    return task;
  });
};

function getDateStr(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function calculateRecurringStreak(completionLog: string[], task: Task): number {
  const logSet = new Set(completionLog);
  let streak = 0;
  const d = new Date();
  d.setHours(12, 0, 0, 0);

  for (let i = 0; i < 365; i++) {
    const dateStr = getDateStr(d);
    if (isRecurrenceDate(dateStr, task)) {
      if (logSet.has(dateStr)) {
        streak++;
      } else {
        break;
      }
    }
    d.setDate(d.getDate() - 1);
  }
  return streak;
}

export function getRecurringCompletionRate(task: Task, days: number = 30): { completed: number; expected: number; rate: number } {
  const log = new Set(task.completionLog || []);
  let completed = 0;
  let expected = 0;
  const d = new Date();
  d.setHours(12, 0, 0, 0);

  for (let i = 0; i < days; i++) {
    const dateStr = getDateStr(d);
    if (isRecurrenceDate(dateStr, task)) {
      expected++;
      if (log.has(dateStr)) completed++;
    }
    d.setDate(d.getDate() - 1);
  }

  return { completed, expected, rate: expected > 0 ? Math.round((completed / expected) * 100) : 0 };
}

export function TaskProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const { dataVersion } = useDataVersion();
  const userId = user?.id ?? null;
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const savedTasks = LocalStorage.getTasks();
    const todayStr = new Date().toDateString();
    let needsSave = false;
    const processed = savedTasks.map(task => {
      if (task.isRecurring && task.status === 'Completed' && task.completedAt) {
        const completedDateStr = new Date(task.completedAt).toDateString();
        if (completedDateStr !== todayStr) {
          needsSave = true;
          return { ...task, status: 'Pending' as const };
        }
      }
      return task;
    });
    setTasks(processed);
    if (needsSave) {
      LocalStorage.saveTasks(processed);
    }
    setLoading(false);
  }, [dataVersion]);

  const createTask = useCallback((
    title: string,
    description: string = '',
    category: TaskCategory = 'Personal',
    priority: Priority = 'High',
    effort: Effort = 'Low',
    isRecurring: boolean = false,
    recurrencePattern?: RecurrencePattern,
    specificDays?: number[],
    goalId?: string,
    dueDate?: Date,
    monthDay?: number,
    dueTime?: string,
    options: TaskCaptureOptions = {}
  ): Task => {
    const xpValue = getTaskXPValue({
      category,
      priority,
      effort,
    } as Task);

    const newTask: Task = {
      id: uuidv4(),
      title,
      description,
      category,
      priority,
      effort,
      status: 'Pending',
      isRecurring,
      recurrencePattern,
      recurrenceRule: options.recurrenceRule,
      specificDays,
      monthDay,
      goalId,
      dueDate,
      dueTime,
      dueReminderOffsets: options.dueReminderOffsets,
      inbox: options.inbox,
      scheduledDate: normalizeLocalDateString(options.scheduledDate),
      scheduledTime: normalizeLocalTime(options.scheduledTime),
      durationMinutes: options.durationMinutes == null
        ? undefined
        : normalizeDurationMinutes(options.durationMinutes),
      createdAt: new Date(),
      xpValue,
    };

    setTasks(prev => {
      const updated = [...prev, newTask];
      saveTasksToStore(updated, userId);
      return updated;
    });
    
    return newTask;
  }, [userId]);

  const updateTask = useCallback((taskId: string, updates: Partial<Task>) => {
    setTasks(prev => {
      const updated = updateTaskInArray(prev, taskId, updates);
      saveTasksToStore(updated, userId);
      return updated;
    });
  }, [userId]);

  const updateTasks = useCallback((taskIds: string[], updates: Partial<Task>): BulkPatch<Task>[] => {
    // Changing these recalculates xpValue, so capture it too or undo would
    // restore the old priority against the new XP.
    const affectsXP = 'priority' in updates || 'effort' in updates || 'category' in updates;
    const patches = collectBulkPatches(tasks, taskIds, updates, affectsXP ? ['xpValue'] : []);
    if (patches.length === 0) return [];

    const targets = new Set(taskIds);
    setTasks(prev => {
      const updated = prev.map(task => {
        if (!targets.has(task.id)) return task;
        const next = { ...task, ...updates };
        if (affectsXP) next.xpValue = getTaskXPValue(next);
        return next;
      });
      saveTasksToStore(updated, userId);
      return updated;
    });

    return patches;
  }, [tasks, userId]);

  const revertTasks = useCallback((patches: BulkPatch<Task>[]) => {
    if (patches.length === 0) return;
    setTasks(prev => {
      const updated = revertBulkUpdate(prev, patches);
      saveTasksToStore(updated, userId);
      return updated;
    });
  }, [userId]);

  const linkTaskToGoal = useCallback((taskId: string, goalId: string) => {
    setTasks(prev => {
      const updated = updateTaskInArray(prev, taskId, { goalId });
      saveTasksToStore(updated, userId);
      return updated;
    });
  }, [userId]);

  const unlinkTaskFromGoal = useCallback((taskId: string) => {
    setTasks(prev => {
      const updated = updateTaskInArray(prev, taskId, { goalId: undefined });
      saveTasksToStore(updated, userId);
      return updated;
    });
  }, [userId]);

  const getTasksByGoal = useCallback((goalId: string): Task[] => {
    return tasks.filter(task => task.goalId === goalId);
  }, [tasks]);

  const deleteTask = useCallback((taskId: string) => {
    setTasks(prev => {
      const updated = prev.filter(task => task.id !== taskId);
      saveTasksToStore(updated, userId);
      return updated;
    });
  }, [userId]);

  const deleteTasks = useCallback((taskIds: string[]): Task[] => {
    const idSet = new Set(taskIds);
    const removed = tasks.filter(task => idSet.has(task.id));
    if (removed.length === 0) return [];
    setTasks(prev => {
      const updated = prev.filter(task => !idSet.has(task.id));
      saveTasksToStore(updated, userId);
      return updated;
    });
    return removed;
  }, [tasks, userId]);

  const restoreTasks = useCallback((tasksToRestore: Task[]) => {
    if (tasksToRestore.length === 0) return;
    setTasks(prev => {
      const existing = new Set(prev.map(task => task.id));
      const updated = [...prev, ...tasksToRestore.filter(task => !existing.has(task.id))];
      saveTasksToStore(updated, userId);
      return updated;
    });
  }, [userId]);

  const completeTask = useCallback((taskId: string) => {
    setTasks(prev => {
      const task = prev.find(t => t.id === taskId);
      if (!task) return prev;

      const todayStr = getDateStr(new Date());
      const updates: Partial<Task> = {
        status: 'Completed',
        completedAt: new Date(),
      };

      if (task.isRecurring) {
        const log = task.completionLog || [];
        if (!log.includes(todayStr)) {
          updates.completionLog = [...log, todayStr];
        } else {
          updates.completionLog = log;
        }

        const streak = calculateRecurringStreak(updates.completionLog, task);
        updates.streakCount = streak;
        updates.longestStreak = Math.max(streak, task.longestStreak || 0);
      }

      const updated = updateTaskInArray(prev, taskId, updates);
      saveTasksToStore(updated, userId);
      return updated;
    });
  }, [userId]);

  const uncompleteTask = useCallback((taskId: string) => {
    setTasks(prev => {
      const updated = updateTaskInArray(prev, taskId, {
        status: 'Pending',
        completedAt: undefined,
      });
      saveTasksToStore(updated, userId);
      return updated;
    });
  }, [userId]);

  const getTodayStr = useCallback((): string => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }, []);

  const getTodaysTasks = useCallback((): Task[] => {
    const todayStr = getTodayStr();
    
    return tasks
      .filter(task => {
        // For recurring tasks: if completed on a PREVIOUS day, treat as available again
        if (task.isRecurring && task.status === 'Completed' && task.completedAt) {
          const completedStr = getLocalDateString(new Date(task.completedAt));
          if (completedStr === todayStr) {
            return true; // completed today — show in completed section
          }
          // Completed on a previous day — check if it's scheduled for today and show as pending
        }

        // Non-recurring completed tasks stay hidden
        if (task.status === 'Completed' && !task.isRecurring) return false;
        // Recurring completed today — already handled above
        if (task.status === 'Completed' && task.isRecurring) {
          const completedStr = task.completedAt ? getLocalDateString(new Date(task.completedAt)) : '';
          if (completedStr === todayStr) return true;
          // Fall through to recurring schedule check below
        }

        // A recurring task never bypasses occurrence state merely because it also
        // has an explicit calendar block.
        // Inbox work is intentionally inert until it is clarified. A defensive
        // exception keeps explicitly scheduled legacy data visible.
        if (task.inbox === true && !isTaskScheduledOn(task, todayStr)) return false;
        
        // 1. Explicitly scheduled today (including legacy focusedDate data).
        // Legacy dates do not require isFocusedToday: that flag was sticky and
        // caused otherwise valid focusedDate values to disappear.
        if (isTaskScheduledOn(task, todayStr)) {
          return true;
        }
        
        // A later date the user picked wins over due dates and carrying forward,
        // otherwise "Tomorrow" would leave the task sitting on Today.
        const plannedFor = getScheduledDate(task);
        if (!task.isRecurring && plannedFor && plannedFor > todayStr) return false;

        // 2. Due today
        if (task.dueDate) {
          const dueDate = new Date(task.dueDate);
          dueDate.setHours(0, 0, 0, 0);
          const todayDate = new Date();
          todayDate.setHours(0, 0, 0, 0);
          if (dueDate.getTime() === todayDate.getTime()) {
            return true;
          }
        }
        
        // 3. Overdue (past due date)
        if (task.dueDate) {
          const dueDate = new Date(task.dueDate);
          dueDate.setHours(0, 0, 0, 0);
          const todayDate = new Date();
          todayDate.setHours(0, 0, 0, 0);
          if (dueDate < todayDate) {
            return true;
          }
        }
        
        // 4. Recurring tasks (may be Pending or Completed-on-previous-day)
        if (task.isRecurring) return isRecurrenceDate(todayStr, task);
        
        // 5. Carried forward tasks
        if (task.status === 'Carried Forward') return true;
        
        return false;
      })
      .map(task => {
        // Auto-reset recurring tasks completed on a previous day so they appear as pending
        if (task.isRecurring && task.status === 'Completed' && task.completedAt) {
          const completedStr = getLocalDateString(new Date(task.completedAt));
          if (completedStr !== todayStr) {
            return { ...task, status: 'Pending' as const };
          }
        }
        return task;
      })
      .sort((a, b) => {
        const priorityOrder = { High: 0, Low: 1 };
        const effortOrder = { High: 0, Low: 1 };

        // Calendar blocks lead the day in chronological order. Flexible tasks
        // retain the existing overdue/priority/effort ordering below.
        const aTimed = normalizeLocalTime(a.scheduledTime);
        const bTimed = normalizeLocalTime(b.scheduledTime);
        if (aTimed && bTimed && aTimed !== bTimed) return aTimed.localeCompare(bTimed);
        if (aTimed) return -1;
        if (bTimed) return 1;
        
        // Sort overdue first, then by priority, then effort
        const aOverdue = a.dueDate && new Date(a.dueDate) < new Date() ? -1 : 0;
        const bOverdue = b.dueDate && new Date(b.dueDate) < new Date() ? -1 : 0;
        
        if (aOverdue !== bOverdue) return aOverdue - bOverdue;
        if (priorityOrder[a.priority] !== priorityOrder[b.priority]) {
          return priorityOrder[a.priority] - priorityOrder[b.priority];
        }
        return effortOrder[a.effort] - effortOrder[b.effort];
      });
  }, [tasks, getTodayStr]);

  const carryForwardTasks = useCallback(() => {
    const today = new Date();
    const todayStr = today.toDateString();
    
    setTasks(prev => {
      const updated = prev.map(task => {
        // Reset recurring tasks that were completed on a previous day
        if (task.isRecurring && task.status === 'Completed' && task.completedAt) {
          const completedDateStr = new Date(task.completedAt).toDateString();
          if (completedDateStr !== todayStr) {
            return { ...task, status: 'Pending' as const };
          }
        }

        const taskDate = new Date(task.createdAt).toDateString();
        if (
          task.status === 'Pending' &&
          !task.isRecurring &&
          task.inbox !== true &&
          taskDate !== todayStr
        ) {
          return { ...task, status: 'Carried Forward' as const };
        }
        return task;
      });
      saveTasksToStore(updated, userId);
      return updated;
    });
  }, [userId]);

  const getTasksByCategory = useCallback((category: TaskCategory): Task[] => {
    return tasks.filter(task => task.category === category);
  }, [tasks]);

  const getTasksByStatus = useCallback((status: Task['status']): Task[] => {
    return tasks.filter(task => task.status === status);
  }, [tasks]);

  const getTotalXP = useCallback((): number => {
    return tasks
      .filter(t => t.status === 'Completed')
      .reduce((sum, task) => sum + task.xpValue, 0);
  }, [tasks]);

  const scheduleTask = useCallback((taskId: string, schedule: TaskScheduleInput) => {
    const date = normalizeLocalDateString(schedule.date);
    if (!date) return;
    const todayStr = getLocalDateString();
    setTasks(prev => {
      const updated = updateTaskInArray(prev, taskId, {
        scheduledDate: date,
        scheduledTime: normalizeLocalTime(schedule.time),
        durationMinutes: schedule.durationMinutes == null
          ? undefined
          : normalizeDurationMinutes(schedule.durationMinutes),
        scheduledReminderOffsets: schedule.time && schedule.reminderOffsets?.length
          ? schedule.reminderOffsets
          : undefined,
        // Dual-write the legacy fields while older screens are rolled forward.
        isFocusedToday: date === todayStr,
        focusedDate: date,
        inbox: false,
      });
      saveTasksToStore(updated, userId);
      return updated;
    });
  }, [userId]);

  const unscheduleTask = useCallback((taskId: string) => {
    setTasks(prev => {
      const updated = updateTaskInArray(prev, taskId, {
        scheduledDate: undefined,
        scheduledTime: undefined,
        durationMinutes: undefined,
        scheduledReminderOffsets: undefined,
        isFocusedToday: false,
        focusedDate: undefined,
      });
      saveTasksToStore(updated, userId);
      return updated;
    });
  }, [userId]);

  const setTaskInbox = useCallback((taskId: string, inbox: boolean) => {
    updateTask(taskId, { inbox });
  }, [updateTask]);

  const addToToday = useCallback((taskId: string) => {
    scheduleTask(taskId, { date: getLocalDateString() });
  }, [scheduleTask]);

  const removeFromToday = useCallback((taskId: string) => {
    unscheduleTask(taskId);
  }, [unscheduleTask]);

  // Get tasks suggested for "Plan Your Day" - pending tasks not already in today (exclude recurring; they auto-appear on scheduled days)
  const getSuggestedTasks = useCallback((): Task[] => {
    const todayTasks = getTodaysTasks();
    const todayTaskIds = new Set(todayTasks.map(t => t.id));
    
    return tasks
      .filter(task => {
        if (task.status === 'Completed') return false;
        if (task.inbox === true) return false;
        if (task.isRecurring) return false; // recurring tasks auto-added to their scheduled day
        if (todayTaskIds.has(task.id)) return false;
        return true;
      })
      .sort((a, b) => {
        // Sort by priority first
        const priorityOrder = { High: 0, Low: 1 };
        if (priorityOrder[a.priority] !== priorityOrder[b.priority]) {
          return priorityOrder[a.priority] - priorityOrder[b.priority];
        }
        // Then by due date (closest first)
        if (a.dueDate && b.dueDate) {
          return new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime();
        }
        if (a.dueDate) return -1;
        if (b.dueDate) return 1;
        return 0;
      })
      .slice(0, 10); // Limit suggestions
  }, [tasks, getTodaysTasks]);

  const hasSeenPlanYourDay = useCallback((): boolean => {
    const todayStr = getTodayStr();
    const lastSeen = localStorage.getItem('planYourDay_lastSeen');
    return lastSeen === todayStr;
  }, [getTodayStr]);

  const markPlanYourDaySeen = useCallback(() => {
    const todayStr = getTodayStr();
    localStorage.setItem('planYourDay_lastSeen', todayStr);
  }, [getTodayStr]);

  const skipOccurrence = useCallback((taskId: string, occurrenceDate?: string) => {
    const date = normalizeLocalDateString(occurrenceDate) ?? getTodayStr();
    setTasks(prev => {
      const updated = prev.map(task => {
        if (task.id !== taskId) return task;
        const existing = task.skippedDates ?? [];
        return {
          ...task,
          skippedDates: existing.includes(date) ? existing : [...existing, date],
          recurrenceRule: withSkippedOccurrence(task, date),
        };
      });
      saveTasksToStore(updated, userId);
      return updated;
    });
  }, [getTodayStr, userId]);

  const endRecurringFrom = useCallback((taskId: string, date: string) => {
    if (!normalizeLocalDateString(date)) return;
    setTasks(prev => {
      const updated = prev.map(task => task.id === taskId
        ? { ...task, recurrenceRule: endRecurrenceBefore(task, date) }
        : task
      );
      saveTasksToStore(updated, userId);
      return updated;
    });
  }, [userId]);

  const rescheduleOccurrence = useCallback((taskId: string, date: string, rescheduledDate: string) => {
    if (!normalizeLocalDateString(date) || !normalizeLocalDateString(rescheduledDate)) return;
    setTasks(prev => {
      const updated = prev.map(task => task.id === taskId
        ? { ...task, recurrenceRule: withRescheduledOccurrence(task, date, rescheduledDate) }
        : task
      );
      saveTasksToStore(updated, userId);
      return updated;
    });
  }, [userId]);

  const pauseRecurring = useCallback((taskId: string, days: number) => {
    const until = new Date();
    until.setDate(until.getDate() + days);
    const untilStr = getLocalDateString(until);
    setTasks(prev => {
      const updated = updateTaskInArray(prev, taskId, { pausedUntil: untilStr });
      saveTasksToStore(updated, userId);
      return updated;
    });
  }, [userId]);

  const resumeRecurring = useCallback((taskId: string) => {
    setTasks(prev => {
      const updated = updateTaskInArray(prev, taskId, { pausedUntil: undefined });
      saveTasksToStore(updated, userId);
      return updated;
    });
  }, [userId]);

  return (
    <TaskContext.Provider value={{
      tasks,
      loading,
      createTask,
      updateTask,
      updateTasks,
      revertTasks,
      deleteTask,
      deleteTasks,
      restoreTasks,
      completeTask,
      uncompleteTask,
      getTodaysTasks,
      carryForwardTasks,
      getTasksByCategory,
      getTasksByStatus,
      getTotalXP,
      linkTaskToGoal,
      unlinkTaskFromGoal,
      getTasksByGoal,
      addToToday,
      removeFromToday,
      scheduleTask,
      unscheduleTask,
      setTaskInbox,
      getSuggestedTasks,
      hasSeenPlanYourDay,
      markPlanYourDaySeen,
      skipOccurrence,
      rescheduleOccurrence,
      endRecurringFrom,
      pauseRecurring,
      resumeRecurring,
    }}>
      {children}
    </TaskContext.Provider>
  );
}

export function useTaskContext() {
  const context = useContext(TaskContext);
  if (!context) {
    throw new Error('useTaskContext must be used within a TaskProvider');
  }
  return context;
}
