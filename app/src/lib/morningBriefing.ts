import type { HabitWithLogs } from '../context/HabitContext';
import type { DailyLog, Goal, Task } from '../types';
import { getLocalDateString, getScheduledDate } from './dateUtils';

const CACHE_PREFIX = 'assisy_morning_briefing_';

export interface MorningBriefingInputs {
  tasks: Task[];
  goals: Goal[];
  habits: HabitWithLogs[];
  recentLogs: DailyLog[];
  now?: Date;
}

export interface MorningBriefingData {
  date: string;
  dayOfWeek: string;
  timeOfDay: 'morning' | 'afternoon' | 'evening';
  today: {
    pending: number;
    scheduled: Array<{
      title: string;
      time?: string;
      durationMinutes?: number;
      priority: Task['priority'];
    }>;
  };
  overdue: Array<{ title: string; dueDate: string }>;
  upcomingDeadlines: Array<{ title: string; dueDate: string }>;
  activeGoals: Array<{ title: string; targetDate?: string; nextAction?: string }>;
  habitsAtRisk: Array<{ name: string; streak: number; target: number; completed: number }>;
  recentEnergy: Array<{ date: string; level: number }>;
  yesterdayCompleted: number;
}

type StorageReader = Pick<Storage, 'getItem'>;
type StorageWriter = Pick<Storage, 'setItem'>;

export function getMorningBriefingCacheKey(date: Date = new Date()): string {
  return `${CACHE_PREFIX}${getLocalDateString(date)}`;
}

export function readMorningBriefingCache(
  date: Date = new Date(),
  storage: StorageReader = window.localStorage,
): string | null {
  try {
    return storage.getItem(getMorningBriefingCacheKey(date));
  } catch {
    return null;
  }
}

export function writeMorningBriefingCache(
  text: string,
  date: Date = new Date(),
  storage: StorageWriter = window.localStorage,
): void {
  try {
    storage.setItem(getMorningBriefingCacheKey(date), text);
  } catch {
    // A briefing is an enhancement. Storage pressure must not block Today.
  }
}

export function buildMorningBriefingData({
  tasks,
  goals,
  habits,
  recentLogs,
  now = new Date(),
}: MorningBriefingInputs): MorningBriefingData {
  const today = getLocalDateString(now);
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const upcomingLimit = new Date(startOfToday);
  upcomingLimit.setDate(upcomingLimit.getDate() + 7);
  const yesterday = new Date(startOfToday);
  yesterday.setDate(yesterday.getDate() - 1);
  const yesterdayKey = getLocalDateString(yesterday);

  const pendingTasks = tasks.filter(task => task.status !== 'Completed');
  const scheduledToday = pendingTasks
    .filter(task => getScheduledDate(task) === today)
    .sort((a, b) => (a.scheduledTime ?? '99:99').localeCompare(b.scheduledTime ?? '99:99'))
    .map(task => ({
      title: task.title,
      ...(task.scheduledTime ? { time: task.scheduledTime } : {}),
      ...(task.durationMinutes ? { durationMinutes: task.durationMinutes } : {}),
      priority: task.priority,
    }));

  const overdue = pendingTasks
    .filter(task => task.dueDate && task.dueDate < startOfToday)
    .sort((a, b) => a.dueDate!.getTime() - b.dueDate!.getTime())
    .slice(0, 5)
    .map(task => ({ title: task.title, dueDate: getLocalDateString(task.dueDate!) }));

  const upcomingDeadlines = pendingTasks
    .filter(task => task.dueDate && task.dueDate >= startOfToday && task.dueDate <= upcomingLimit)
    .sort((a, b) => a.dueDate!.getTime() - b.dueDate!.getTime())
    .slice(0, 5)
    .map(task => ({ title: task.title, dueDate: getLocalDateString(task.dueDate!) }));

  const habitsAtRisk = habits
    .map(habit => {
      const completed = habit.logs.find(log => log.date === today)?.value ?? 0;
      return {
        name: habit.name,
        streak: habit.streakCount,
        target: habit.dailyTarget ?? 1,
        completed,
      };
    })
    .filter(habit => habit.streak > 0 && habit.completed < habit.target)
    .slice(0, 5);

  const recentEnergy = recentLogs
    .filter((log): log is DailyLog & { energyLevel: number } => log.energyLevel !== undefined)
    .slice(0, 7)
    .map(log => ({ date: getLocalDateString(new Date(log.date)), level: log.energyLevel }));

  const hour = now.getHours();
  const timeOfDay = hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';

  return {
    date: today,
    dayOfWeek: now.toLocaleDateString(undefined, { weekday: 'long' }),
    timeOfDay,
    today: {
      pending: scheduledToday.length,
      scheduled: scheduledToday,
    },
    overdue,
    upcomingDeadlines,
    activeGoals: goals
      .filter(goal => goal.status === 'Active')
      .slice(0, 5)
      .map(goal => ({
        title: goal.title,
        ...(goal.targetDate ? { targetDate: goal.targetDate } : {}),
        ...(goal.nextAction ? { nextAction: goal.nextAction } : {}),
      })),
    habitsAtRisk,
    recentEnergy,
    yesterdayCompleted: tasks.filter(
      task => task.status === 'Completed'
        && task.completedAt
        && getLocalDateString(task.completedAt) === yesterdayKey,
    ).length,
  };
}

export function getMorningBriefingSystemPrompt(data: MorningBriefingData): string {
  return `You are Assisy's concise productivity editor. Prepare a morning briefing for ${data.dayOfWeek}.

Rules:
- Prioritize the user's actual scheduled work, overdue commitments, deadlines, goals, habits, and recent energy.
- Synthesize; do not repeat every statistic.
- Give 2-4 short bullets, each with a concrete next action.
- Include a time or trigger when the data supports it.
- If the desk is light, recommend one useful proactive move.
- Never invent tasks, deadlines, habits, goals, or personal facts.
- Avoid generic encouragement, greetings, sign-offs, and productivity clichés.
- Stay under 120 words.`;
}
