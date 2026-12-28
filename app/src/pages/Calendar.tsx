import { useState, useMemo, useCallback, useEffect, useRef, type DragEvent, type KeyboardEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Sparkles, X, Check, Loader2, Download } from 'lucide-react';
import { useTaskContext } from '../context/TaskContext';
import { useProjectContext } from '../context/ProjectContext';
import { useGoalContext } from '../context/GoalContext';
import { useHabitContext } from '../context/HabitContext';
import { useDailyLogContext } from '../context/DailyLogContext';
import { askAIJson } from '../lib/ai';
import { isExtraAIEnabled } from '../lib/features';
import type { Task } from '../types';
import { projectTasksToTasks } from '../lib/mergeProjectTasks';
import { formatTimeOfDay, getLocalDateString, getScheduledDate, normalizeDurationMinutes, normalizeLocalTime } from '../lib/dateUtils';
import { useUnifiedTaskActions } from '../hooks/useUnifiedTaskActions';
import { CalendarTimeGrid } from '../components/calendar/CalendarTimeGrid';
import { UnscheduledTaskSidebar } from '../components/calendar/UnscheduledTaskSidebar';
import { isUnscheduledTask } from '../lib/calendarScheduling';
import { ScheduleTaskSheet } from '../components/calendar/ScheduleTaskSheet';
import { downloadIcs } from '../lib/ics';
import { getDayActivity } from '../lib/weekActivity';
import { Ring } from '../components/ui/Ring';
import { Button } from '../components/ui';

type ViewMode = 'month' | 'week' | 'day';

interface AIScheduleSuggestion {
  taskTitle: string;
  suggestedDay: string;
  suggestedStartTime: string;
  durationMinutes: number;
  reason: string;
  taskId?: string;
  dismissed?: boolean;
}

function getDaysInMonth(year: number, month: number): Date[] {
  const days: Date[] = [];
  const date = new Date(year, month, 1);
  while (date.getMonth() === month) {
    days.push(new Date(date));
    date.setDate(date.getDate() + 1);
  }
  return days;
}

function isSameDay(a: Date, b: Date): boolean {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

function getWeekDays(anchorDate: Date): Date[] {
  const d = new Date(anchorDate);
  const dayOfWeek = d.getDay();
  const mondayOffset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(d);
  monday.setDate(d.getDate() + mondayOffset);

  const days: Date[] = [];
  for (let i = 0; i < 7; i++) {
    const day = new Date(monday);
    day.setDate(monday.getDate() + i);
    days.push(day);
  }
  return days;
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function getInitialViewMode(): ViewMode {
  if (typeof window === 'undefined') return 'month';
  if (window.matchMedia('(max-width: 767px)').matches) return 'day';
  return window.matchMedia('(pointer: coarse)').matches ? 'week' : 'month';
}

export function Calendar() {
  const [searchParams] = useSearchParams();
  const { tasks, createTask, skipOccurrence, rescheduleOccurrence, endRecurringFrom, deleteTask } = useTaskContext();
  const { getTasksBySubProject, subProjects, projects, projectTasks } = useProjectContext();
  const { goals } = useGoalContext();
  const { schedule, unschedule } = useUnifiedTaskActions();
  const { habits, getHabitLogs } = useHabitContext();
  const { dailyLogs, getRecentLogs } = useDailyLogContext();

  const allTasks = useMemo(
    () => [...tasks, ...projectTasksToTasks(subProjects, projects, getTasksBySubProject)],
    [tasks, subProjects, projects, getTasksBySubProject],
  );
  const upcomingBlocks = useMemo(() => {
    const todayString = getLocalDateString();
    return allTasks.filter(task =>
      task.status !== 'Completed'
      && Boolean(task.scheduledTime)
      && (getScheduledDate(task) ?? '') >= todayString
    );
  }, [allTasks]);
  const today = new Date();
  const [currentYear, setCurrentYear] = useState(today.getFullYear());
  const [currentMonth, setCurrentMonth] = useState(today.getMonth());
  const [selectedDate, setSelectedDate] = useState<Date>(today);
  const [viewMode, setViewMode] = useState<ViewMode>(getInitialViewMode);
  const [dragOverDate, setDragOverDate] = useState<string | null>(null);
  const [inlineCreateDate, setInlineCreateDate] = useState<string | null>(null);
  const [inlineCreateTime, setInlineCreateTime] = useState<string | undefined>();
  const [scheduleTask, setScheduleTask] = useState<Task | null>(null);
  const [scheduleDefaultDate, setScheduleDefaultDate] = useState(getLocalDateString(today));
  const inlineInputRef = useRef<HTMLInputElement>(null);
  const openedDeepLinkRef = useRef<string | null>(null);

  useEffect(() => {
    const taskId = searchParams.get('task');
    if (!taskId || openedDeepLinkRef.current === taskId) return;
    const linkedTask = allTasks.find(task => task.id === taskId);
    if (!linkedTask) return;
    openedDeepLinkRef.current = taskId;
    setScheduleDefaultDate(getScheduledDate(linkedTask) ?? getLocalDateString());
    setScheduleTask(linkedTask);
  }, [allTasks, searchParams]);

  // ── AI Smart Scheduling state ──
  const [aiSuggestions, setAiSuggestions] = useState<AIScheduleSuggestion[]>([]);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiPanelOpen, setAiPanelOpen] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const handleAISchedule = useCallback(async () => {
    setAiLoading(true);
    setAiPanelOpen(true);
    setAiError(null);
    try {
      const pendingTasks = allTasks
        .filter(t =>
          t.status === 'Pending'
          && !t.isRecurring
          && t.inbox !== true
          && !getScheduledDate(t)
        )
        .map(t => ({
          id: t.id,
          title: t.title,
          effort: t.effort,
          priority: t.priority,
          category: t.category,
          dueDate: t.dueDate ? getLocalDateString(new Date(t.dueDate)) : null,
        }));

      const recentLogs = getRecentLogs(30);
      const energyByDay: Record<string, { total: number; count: number }> = {};
      for (const log of recentLogs) {
        if (log.energyLevel != null) {
          const d = new Date(log.date);
          const dayName = DAY_NAMES[d.getDay()];
          if (!energyByDay[dayName]) energyByDay[dayName] = { total: 0, count: 0 };
          energyByDay[dayName].total += log.energyLevel;
          energyByDay[dayName].count += 1;
        }
      }
      const energyData: Record<string, number> = {};
      for (const [day, { total, count }] of Object.entries(energyByDay)) {
        energyData[day] = Math.round((total / count) * 10) / 10;
      }

      const wkDays = getWeekDays(selectedDate);
      const scheduledBlocks = allTasks
        .filter(t => {
          const date = getScheduledDate(t);
          return date && wkDays.some(day => getLocalDateString(day) === date);
        })
        .map(t => ({
          title: t.title,
          date: getScheduledDate(t),
          startTime: t.scheduledTime ?? null,
          durationMinutes: t.durationMinutes ?? null,
        }));
      const weekDistribution = wkDays.map(d => {
        const key = getLocalDateString(d);
        const dayTasks = allTasks.filter(t => {
          if (getScheduledDate(t) === key) return true;
          if (t.completedAt && getLocalDateString(new Date(t.completedAt)) === key) return true;
          if (getLocalDateString(new Date(t.createdAt)) === key) return true;
          return false;
        });
        return { day: DAY_NAMES[d.getDay()], taskCount: dayTasks.length };
      });

      const prompt = `You are a productivity scheduling assistant. Based on the user's energy patterns and pending tasks, suggest collision-free task blocks for this week. Energy by day of week: ${JSON.stringify(energyData)}. Current week distribution: ${JSON.stringify(weekDistribution)}. Existing scheduled blocks (do not overlap timed blocks): ${JSON.stringify(scheduledBlocks)}. Pending tasks: ${JSON.stringify(pendingTasks.slice(0, 20))}. Respond with JSON only: {"suggestions": [{"taskTitle": string, "suggestedDay": string (full day name), "suggestedStartTime": string (24-hour HH:MM), "durationMinutes": number (5-1440), "reason": string}]}`;

      const result = await askAIJson<{ suggestions: AIScheduleSuggestion[] }>(prompt, {
        temperature: 0.4,
      });

      const mapped = (result.suggestions ?? []).map(s => {
        const taskTitle = typeof s.taskTitle === 'string' ? s.taskTitle.trim() : '';
        if (!taskTitle) return null;
        const match = pendingTasks.find(
          t => t.title.toLowerCase() === taskTitle.toLowerCase()
            || t.title.toLowerCase().includes(taskTitle.toLowerCase())
            || taskTitle.toLowerCase().includes(t.title.toLowerCase()),
        );
        const suggestedDay = DAY_NAMES.find(
          day => day.toLowerCase() === String(s.suggestedDay ?? '').trim().toLowerCase(),
        ) ?? DAY_NAMES[wkDays[0].getDay()];
        return {
          taskTitle,
          suggestedDay,
          suggestedStartTime: normalizeLocalTime(
            typeof s.suggestedStartTime === 'string' ? s.suggestedStartTime : undefined,
          ) ?? '09:00',
          durationMinutes: normalizeDurationMinutes(Number(s.durationMinutes), 30),
          reason: typeof s.reason === 'string' ? s.reason : '',
          taskId: match?.id,
          dismissed: false,
        };
      }).filter((suggestion): suggestion is NonNullable<typeof suggestion> => suggestion !== null);

      setAiSuggestions(mapped);
    } catch (err) {
      console.error('AI scheduling failed:', err);
      setAiSuggestions([]);
      setAiError('Could not generate a schedule. Check your connection or AI settings, then try again.');
    } finally {
      setAiLoading(false);
    }
  }, [allTasks, getRecentLogs, selectedDate]);

  const acceptSuggestion = useCallback((suggestion: AIScheduleSuggestion) => {
    if (!suggestion.taskId) return;
    const dayIndex = DAY_NAMES.indexOf(suggestion.suggestedDay);
    if (dayIndex === -1) return;

    const wkDays = getWeekDays(selectedDate);
    const targetDay = wkDays.find(d => d.getDay() === dayIndex);
    if (!targetDay) return;

    const dateStr = getLocalDateString(targetDay);
    schedule(suggestion.taskId, {
      date: dateStr,
      time: normalizeLocalTime(suggestion.suggestedStartTime) ?? '09:00',
      durationMinutes: normalizeDurationMinutes(suggestion.durationMinutes, 30),
    });

    setAiSuggestions(prev =>
      prev.map(s => s.taskTitle === suggestion.taskTitle ? { ...s, dismissed: true } : s),
    );
  }, [selectedDate, schedule]);

  const dismissSuggestion = useCallback((taskTitle: string) => {
    setAiSuggestions(prev =>
      prev.map(s => s.taskTitle === taskTitle ? { ...s, dismissed: true } : s),
    );
  }, []);

  const monthLabel = new Date(currentYear, currentMonth).toLocaleString('default', {
    month: 'long',
    year: 'numeric',
  });

  // ── Month view grid data ──

  const daysInMonth = useMemo(() => getDaysInMonth(currentYear, currentMonth), [currentYear, currentMonth]);

  const firstDayOfWeek = useMemo(() => {
    const day = new Date(currentYear, currentMonth, 1).getDay();
    return day === 0 ? 6 : day - 1;
  }, [currentYear, currentMonth]);

  const prevMonthDays = useMemo(() => {
    const days: Date[] = [];
    for (let i = firstDayOfWeek - 1; i >= 0; i--) {
      days.push(new Date(currentYear, currentMonth, -i));
    }
    return days;
  }, [currentYear, currentMonth, firstDayOfWeek]);

  const totalCells = prevMonthDays.length + daysInMonth.length;
  const nextMonthDays = useMemo(() => {
    const remaining = (7 - (totalCells % 7)) % 7;
    const days: Date[] = [];
    for (let i = 1; i <= remaining; i++) {
      days.push(new Date(currentYear, currentMonth + 1, i));
    }
    return days;
  }, [currentYear, currentMonth, totalCells]);

  const allDays = useMemo(
    () => [...prevMonthDays, ...daysInMonth, ...nextMonthDays],
    [prevMonthDays, daysInMonth, nextMonthDays],
  );

  const activityByDate = useMemo(() => new Map(
    getDayActivity(tasks, projectTasks, allDays.map(day => getLocalDateString(day))).map(day => [day.date, day]),
  ), [tasks, projectTasks, allDays]);

  // ── Week view data ──

  const weekDays = useMemo(() => getWeekDays(selectedDate), [selectedDate]);

  const weekLabel = useMemo(() => {
    const start = weekDays[0];
    const end = weekDays[6];
    const fmt = (d: Date) => d.toLocaleDateString('default', { month: 'short', day: 'numeric' });
    return `${fmt(start)} – ${fmt(end)}, ${end.getFullYear()}`;
  }, [weekDays]);
  const visibleScheduleDays = viewMode === 'day' ? [selectedDate] : weekDays;
  const periodLabel = viewMode === 'month'
    ? monthLabel
    : viewMode === 'day'
      ? selectedDate.toLocaleDateString('default', { weekday: 'short', month: 'short', day: 'numeric' })
      : weekLabel;

  // ── Pre-index tasks by date ──

  const tasksByCompletedDate = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of allTasks) {
      if (t.status === 'Completed' && t.completedAt) {
        const key = getLocalDateString(new Date(t.completedAt));
        const arr = map.get(key) ?? [];
        arr.push(t);
        map.set(key, arr);
      }
    }
    return map;
  }, [allTasks]);

  const tasksByDueDate = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of allTasks) {
      if (t.dueDate) {
        const key = getLocalDateString(new Date(t.dueDate));
        const arr = map.get(key) ?? [];
        arr.push(t);
        map.set(key, arr);
      }
    }
    return map;
  }, [allTasks]);

  const tasksByFocusedDate = useMemo(() => {
    const map = new Map<string, Task[]>();
    for (const t of allTasks) {
      const scheduledDate = getScheduledDate(t);
      if (scheduledDate) {
        const arr = map.get(scheduledDate) ?? [];
        arr.push(t);
        map.set(scheduledDate, arr);
      }
    }
    return map;
  }, [allTasks]);

  const habitLogsByDate = useMemo(() => {
    const map = new Map<string, { habitName: string; value: number }[]>();
    for (const habit of habits) {
      const logs = getHabitLogs(habit.id, 365);
      for (const log of logs) {
        // A half-finished habit is not a finished one.
        if (log.value >= (habit.dailyTarget || 1)) {
          const arr = map.get(log.date) ?? [];
          arr.push({ habitName: habit.name, value: log.value });
          map.set(log.date, arr);
        }
      }
    }
    return map;
  }, [habits, getHabitLogs]);

  // ── Check-in logs by date ──

  const checkInByDate = useMemo(() => {
    const map = new Map<string, (typeof dailyLogs)[number]>();
    for (const log of dailyLogs) {
      const d = log.date instanceof Date ? log.date : new Date(log.date);
      const key = getLocalDateString(d);
      map.set(key, log);
    }
    return map;
  }, [dailyLogs]);

  // ── Monthly summary stats ──

  const monthStats = useMemo(() => {
    let completed = 0;
    let due = 0;
    let planned = 0;

    for (const day of daysInMonth) {
      const key = getLocalDateString(day);
      completed += tasksByCompletedDate.get(key)?.length ?? 0;
      due += tasksByDueDate.get(key)?.length ?? 0;
      planned += tasksByFocusedDate.get(key)?.length ?? 0;
    }

    return { completed, due, planned };
  }, [daysInMonth, tasksByCompletedDate, tasksByDueDate, tasksByFocusedDate]);

  // ── Selected day details ──

  const selectedDateStr = getLocalDateString(selectedDate);
  const selectedCompleted = tasksByCompletedDate.get(selectedDateStr) ?? [];
  // Planned first, in time order, then anything else due that day.
  const selectedOpen = [...new Map(
    [...(tasksByFocusedDate.get(selectedDateStr) ?? []), ...(tasksByDueDate.get(selectedDateStr) ?? [])]
      .filter(t => t.status !== 'Completed')
      .map(t => [t.id, t]),
  ).values()].sort((a, b) => (a.scheduledTime ?? '99').localeCompare(b.scheduledTime ?? '99'));
  const selectedHabits = habitLogsByDate.get(selectedDateStr) ?? [];
  const selectedCheckIn = checkInByDate.get(selectedDateStr);
  const hasActivity = selectedCompleted.length > 0 || selectedOpen.length > 0 || selectedHabits.length > 0 || !!selectedCheckIn;

  // ── Navigation ──

  const navigateMonth = (dir: -1 | 1) => {
    const d = new Date(currentYear, currentMonth + dir, 1);
    setCurrentYear(d.getFullYear());
    setCurrentMonth(d.getMonth());
  };

  const navigateWeek = (dir: -1 | 1) => {
    const next = new Date(selectedDate);
    next.setDate(next.getDate() + dir * 7);
    setSelectedDate(next);
    setCurrentYear(next.getFullYear());
    setCurrentMonth(next.getMonth());
  };

  const navigateDay = (dir: -1 | 1) => {
    const next = new Date(selectedDate);
    next.setDate(next.getDate() + dir);
    setSelectedDate(next);
    setCurrentYear(next.getFullYear());
    setCurrentMonth(next.getMonth());
  };

  const navigatePeriod = (dir: -1 | 1) => {
    if (viewMode === 'month') navigateMonth(dir);
    else if (viewMode === 'week') navigateWeek(dir);
    else navigateDay(dir);
  };

  const goToToday = () => {
    const now = new Date();
    setCurrentYear(now.getFullYear());
    setCurrentMonth(now.getMonth());
    setSelectedDate(now);
  };

  const selectedDateLabel = `${selectedDate.toLocaleDateString('default', { weekday: 'long' })} ${selectedDate.getDate()}`;

  // ── Drag & Drop handlers ──

  const handleDragOver = (e: DragEvent<HTMLButtonElement | HTMLDivElement>, dateStr: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    setDragOverDate(dateStr);
  };

  const handleDragLeave = () => {
    setDragOverDate(null);
  };

  const handleDrop = (e: DragEvent<HTMLButtonElement | HTMLDivElement>, dateStr: string) => {
    e.preventDefault();
    setDragOverDate(null);
    const taskId = e.dataTransfer.getData('text/plain');
    if (!taskId) return;

    schedule(taskId, { date: dateStr });
  };

  // ── Inline task creation ──

  const handleInlineCreate = (dateStr: string, title: string) => {
    if (!title.trim()) return;
    const newTask = createTask(
      title.trim(),
      '',
      'Personal',
      'High',
      'Low',
      false,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      { inbox: false },
    );
    schedule(newTask.id, {
      date: dateStr,
      time: inlineCreateTime,
      durationMinutes: inlineCreateTime ? 30 : undefined,
    });
    setInlineCreateDate(null);
    setInlineCreateTime(undefined);
  };

  const handleInlineKeyDown = (e: KeyboardEvent<HTMLInputElement>, dateStr: string) => {
    if (e.key === 'Enter') {
      handleInlineCreate(dateStr, (e.target as HTMLInputElement).value);
    } else if (e.key === 'Escape') {
      setInlineCreateDate(null);
      setInlineCreateTime(undefined);
    }
  };

  const openInlineCreate = (dateStr: string, time?: string) => {
    setInlineCreateDate(dateStr);
    setInlineCreateTime(time);
    setTimeout(() => inlineInputRef.current?.focus(), 50);
  };

  const dayName = (day: Date) => {
    const { done, missed } = activityByDate.get(getLocalDateString(day)) ?? { done: 0, missed: 0 };
    const name = day.toLocaleDateString('default', { weekday: 'long', month: 'long', day: 'numeric' });
    if (getLocalDateString(day) > getLocalDateString(today)) return missed > 0 ? `${name}, ${missed} planned` : name;
    return `${name}, ${done} of ${done + missed} done`;
  };

  const openScheduleTask = (task: Task, defaultDate = selectedDateStr) => {
    setScheduleTask(task);
    setScheduleDefaultDate(defaultDate);
  };

  // ── Inline creation input widget ──

  const InlineCreateInput = ({ dateStr }: { dateStr: string }) => {
    if (inlineCreateDate !== dateStr) return null;
    return (
      <div className="mt-1">
        <input
          ref={inlineInputRef}
          type="text"
          placeholder={inlineCreateTime ? `Task at ${inlineCreateTime}…` : 'Task title…'}
          className="ui-field-control w-full px-4 py-2"
          onKeyDown={(e) => handleInlineKeyDown(e, dateStr)}
          onBlur={(e) => {
            if (e.target.value.trim()) {
              handleInlineCreate(dateStr, e.target.value);
            } else {
              setInlineCreateDate(null);
              setInlineCreateTime(undefined);
            }
          }}
        />
      </div>
    );
  };

  // ══════════════════════════════════════
  // RENDER
  // ══════════════════════════════════════

  return (
    <div
      className="space-y-6"
      onTouchStart={(event) => event.stopPropagation()}
      onTouchEnd={(event) => event.stopPropagation()}
    >
      <header className="flex items-start justify-between gap-4">
        <div>
          <h1 className="page-title">Calendar</h1>
          <p className="page-note tabular-nums">
            {monthStats.completed} finished in {new Date(currentYear, currentMonth).toLocaleString('default', { month: 'long' })}
          </p>
        </div>
        <Button
          icon={Download}
          disabled={upcomingBlocks.length === 0}
          onClick={() => downloadIcs(upcomingBlocks, 'assisy-upcoming-blocks', 'Assisy upcoming blocks')}
          className="disabled:opacity-40"
          title="Export all upcoming timed blocks"
        >
          Export
        </Button>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <div className="segmented" role="group" aria-label="Calendar view">
          {(['day', 'week', 'month'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => setViewMode(mode)}
              aria-pressed={viewMode === mode}
              className={`px-6 text-sm capitalize transition-colors ${
                viewMode === mode ? 'bg-[var(--surface-inset)] text-[var(--ink)]' : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
              }`}
            >
              {mode}
            </button>
          ))}
        </div>
        {isExtraAIEnabled() && (
          <Button icon={aiLoading ? Loader2 : Sparkles} onClick={handleAISchedule} disabled={aiLoading}>AI Schedule</Button>
        )}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0 space-y-6">
        <section className="panel p-3 md:p-6" aria-label="Calendar controls and schedule">
          <div className="mb-3 flex items-center gap-1 px-2 md:mb-6">
            <h2 className="min-w-0 flex-1 text-xl md:text-2xl" aria-live="polite">{periodLabel}</h2>
            <button
              type="button"
              onClick={goToToday}
              className="ui-control min-h-12 px-3 text-sm font-semibold text-[var(--action)] hover:bg-[var(--state-hover)]"
            >
              Today
            </button>
            {([['Previous period', -1, ChevronLeft], ['Next period', 1, ChevronRight]] as const).map(([label, direction, Icon]) => (
              <button
                key={label}
                type="button"
                aria-label={label}
                onClick={() => navigatePeriod(direction)}
                className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--surface-subtle)] hover:bg-[var(--surface-inset)]"
              >
                <Icon size={20} aria-hidden="true" />
              </button>
            ))}
          </div>

          {/* ── MONTH VIEW ── */}
          {viewMode === 'month' && (
            <>
              <div className="grid grid-cols-7">
                {WEEKDAYS.map((day) => (
                  <div key={day} className="py-2 text-center text-sm font-semibold text-[var(--ink-muted)]">
                    <span aria-hidden="true" className="sm:hidden">{day[0]}</span>
                    <span className="sr-only sm:not-sr-only">{day}</span>
                  </div>
                ))}
              </div>

              {/* Past days show how much got done, coming days show how much is planned. */}
              <div className="grid grid-cols-7 gap-y-1">
                {allDays.map((day) => {
                  const dateStr = getLocalDateString(day);
                  const isCurrentMonth = day.getMonth() === currentMonth;
                  const isToday = isSameDay(day, today);
                  const isSelected = isSameDay(day, selectedDate);
                  const isFuture = dateStr > getLocalDateString(today);
                  const { done, missed } = activityByDate.get(dateStr) ?? { done: 0, missed: 0 };

                  return (
                    <button
                      key={dateStr}
                      type="button"
                      onClick={() => setSelectedDate(day)}
                      onDragOver={(e) => handleDragOver(e, dateStr)}
                      onDragLeave={handleDragLeave}
                      onDrop={(e) => handleDrop(e, dateStr)}
                      aria-label={dayName(day)}
                      aria-pressed={isSelected}
                      aria-current={isToday ? 'date' : undefined}
                      className={`grid place-items-center rounded-2xl py-1 transition-colors md:rounded-3xl md:py-2 ${
                        dragOverDate === dateStr
                          ? 'bg-[var(--action-soft)]'
                          : isSelected ? 'bg-[var(--surface-inset)]' : 'hover:bg-[var(--state-hover)]'
                      }`}
                    >
                      <span className="relative grid h-10 w-10 place-items-center md:h-14 md:w-14">
                        {isCurrentMonth && !isFuture && (isToday || done + missed > 0) && (
                          <Ring value={done + missed > 0 ? done / (done + missed) : 0} size={56} stroke={6.5} className="calendar-ring absolute inset-0 h-full w-full" />
                        )}
                        <span className={`relative text-sm font-bold tabular-nums md:text-base ${
                          isToday ? 'text-[var(--action)]' : isCurrentMonth ? 'text-[var(--ink)]' : 'text-[var(--ink-muted)]'
                        }`}>
                          {day.getDate()}
                        </span>
                        {isCurrentMonth && isFuture && missed > 0 && (
                          <span className="absolute bottom-0.5 flex gap-1 md:bottom-1.5" aria-hidden="true">
                            {Array.from({ length: Math.min(3, missed) }, (_, dot) => (
                              <span key={dot} className="h-1.5 w-1.5 rounded-full bg-[var(--ink-muted)]" />
                            ))}
                          </span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* ── WEEK VIEW ── */}
          {viewMode !== 'month' && (
            <div className="space-y-4">
              {/* Collapsed so the schedule stays on the first screen. */}
              <details className="group rounded-2xl bg-[var(--surface-subtle)] lg:hidden">
                <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-4 text-sm font-semibold text-[var(--action)]">
                  <span>Tasks to schedule ({allTasks.filter(isUnscheduledTask).length})</span>
                  <ChevronRight className="h-4 w-4 transition-transform group-open:rotate-90 motion-reduce:transition-none" aria-hidden="true" />
                </summary>
                <UnscheduledTaskSidebar
                  tasks={allTasks}
                  goals={goals}
                  projects={projects}
                  onOpenTask={(task) => openScheduleTask(task)}
                />
              </details>
              <CalendarTimeGrid
                days={visibleScheduleDays}
                tasks={allTasks}
                selectedDate={selectedDate}
                onSelectDate={setSelectedDate}
                onOpenTask={openScheduleTask}
                onSchedule={schedule}
                onInlineCreate={openInlineCreate}
              />
              {inlineCreateDate && visibleScheduleDays.some((day) => getLocalDateString(day) === inlineCreateDate) && (
                <div className="rounded-2xl bg-[var(--surface-subtle)] p-4">
                  <p className="mb-2 text-sm font-semibold">
                    New task · {inlineCreateDate}{inlineCreateTime ? ` at ${inlineCreateTime}` : ''}
                  </p>
                  <InlineCreateInput dateStr={inlineCreateDate} />
                </div>
              )}
            </div>
          )}
        </section>

        {/* ── AI SUGGESTIONS PANEL ── */}
        {aiPanelOpen && (
          <section className="panel p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-[var(--warning)]" />
                <h2 className="text-xl font-bold tracking-[-0.015em] text-[var(--ink)]">
                  AI Schedule Suggestions
                </h2>
              </div>
              <button
                aria-label="Close"
                onClick={() => setAiPanelOpen(false)}
                className="ui-control flex h-10 w-10 items-center justify-center text-[var(--ink-muted)] transition-colors hover:bg-[var(--state-hover)] hover:text-[var(--ink)]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {aiLoading ? (
              <div className="flex items-center justify-center py-8 gap-2">
                <Loader2 className="h-5 w-5 animate-spin text-[var(--warning)]" />
                <span className="text-sm text-[var(--ink-secondary)]">Analyzing your energy patterns and tasks…</span>
              </div>
            ) : aiError ? (
              <div className="border border-[var(--danger)] bg-[var(--danger-soft)] p-4 text-center">
                <p className="text-sm text-[var(--danger)]">{aiError}</p>
                <button
                  type="button"
                  onClick={handleAISchedule}
                  className="ui-control mt-3 border border-[var(--danger)] px-3 py-2 text-xs font-semibold text-[var(--danger)] hover:bg-[var(--state-hover)]"
                >
                  Try again
                </button>
              </div>
            ) : aiSuggestions.filter(s => !s.dismissed).length === 0 ? (
              <p className="py-4 text-center text-sm text-[var(--ink-muted)]">
                {aiSuggestions.length > 0 ? 'All suggestions handled!' : 'No suggestions available. Make sure you have pending tasks and recent check-in data.'}
              </p>
            ) : (
              <div className="space-y-3">
                {aiSuggestions.filter(s => !s.dismissed).map((suggestion) => (
                  <div
                    key={suggestion.taskTitle}
                    className="flex items-start gap-3 border-t border-[var(--rule)] bg-[var(--surface-subtle)] p-3"
                  >
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium text-[var(--ink)]">
                        {suggestion.taskTitle}
                      </p>
                      <p className="mt-1 flex items-center gap-1 text-xs text-[var(--warning)]">
                        <CalendarDays className="h-3 w-3" aria-hidden="true" />
                        {suggestion.suggestedDay} · {suggestion.suggestedStartTime} · {suggestion.durationMinutes}m
                      </p>
                      <p className="mt-1 text-xs text-[var(--ink-muted)]">
                        {suggestion.reason}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 pt-1">
                      {suggestion.taskId && (
                        <button
                          onClick={() => acceptSuggestion(suggestion)}
                          className="ui-control flex h-10 w-10 items-center justify-center border border-[var(--success)] bg-[var(--success-soft)] text-[var(--success)] transition-colors hover:bg-[var(--state-hover)]"
                          title="Accept suggestion"
                          aria-label="Accept suggestion"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        onClick={() => dismissSuggestion(suggestion.taskTitle)}
                        className="ui-control flex h-10 w-10 items-center justify-center border border-[var(--rule)] text-[var(--ink-muted)] transition-colors hover:bg-[var(--state-hover)] hover:text-[var(--ink)]"
                        title="Dismiss suggestion"
                        aria-label="Dismiss suggestion"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

      </div>

      <div className="min-w-0 space-y-6">
        <section aria-label={selectedDateLabel}>
          <div className="mb-2 flex items-center justify-between">
            <h2 className="section-title">{selectedDateLabel}</h2>
            <button
              type="button"
              onClick={() => openInlineCreate(selectedDateStr)}
              className="flex h-12 w-12 items-center justify-center rounded-full text-[var(--action)] hover:bg-[var(--action-soft)]"
              title="Add calendar block"
              aria-label={`Add calendar block on ${selectedDateLabel}`}
            >
              <Plus size={20} aria-hidden="true" />
            </button>
          </div>

          {viewMode === 'month' && <InlineCreateInput dateStr={selectedDateStr} />}

          {!hasActivity ? (
            inlineCreateDate !== selectedDateStr && (
              <div className="panel p-6">
                <p className="font-semibold">Nothing here yet</p>
                <button type="button" onClick={() => openInlineCreate(selectedDateStr)} className="mt-1 min-h-12 font-semibold text-[var(--action)] hover:underline">
                  Add something
                </button>
              </div>
            )
          ) : (
            <div className="panel mt-2 px-6 py-2">
              <ul>
                {selectedOpen.map((t) => (
                  <li key={t.id} className="border-b border-[var(--rule)] last:border-b-0">
                    <button type="button" onClick={() => openScheduleTask(t, selectedDateStr)} className="flex min-h-12 w-full items-center gap-3 py-2 text-left font-semibold">
                      <span className="h-[1.375rem] w-[1.375rem] shrink-0 rounded-full border-2 border-[var(--control-rule)]" aria-hidden="true" />
                      <span className="min-w-0 flex-1">{t.title}</span>
                      {t.scheduledTime && getScheduledDate(t) === selectedDateStr
                        ? <span className="shrink-0 text-sm font-medium tabular-nums text-[var(--ink-muted)]">{formatTimeOfDay(t.scheduledTime)}</span>
                        : getScheduledDate(t) !== selectedDateStr && <span className="shrink-0 text-sm font-medium text-[var(--ink-muted)]">Due</span>}
                    </button>
                  </li>
                ))}
                {[
                  ...selectedCompleted.map(t => ({ key: t.id, name: t.title })),
                  ...selectedHabits.map(h => ({ key: `habit-${h.habitName}`, name: h.habitName })),
                ].map(({ key, name }) => (
                  <li key={key} className="flex min-h-12 items-center gap-3 border-b border-[var(--rule)] py-2 last:border-b-0">
                    <span className="flex h-[1.375rem] w-[1.375rem] shrink-0 items-center justify-center rounded-full bg-[var(--fill)] text-[var(--fill-ink)]">
                      <Check size={13} strokeWidth={4} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1 text-[var(--ink-muted)]">{name}<span className="sr-only"> done</span></span>
                  </li>
                ))}
              </ul>

              {/* Daily Check-In */}
              {selectedCheckIn && (
                <div className="py-3">
                  <h3 className="flex justify-between font-bold">
                    Check-in
                    {selectedCheckIn.energyLevel && (
                      <span className="font-medium tabular-nums text-[var(--ink-muted)]">Energy {selectedCheckIn.energyLevel} of 10</span>
                    )}
                  </h3>
                  <div className="mt-2 space-y-3">
                    {[
                      { html: selectedCheckIn.wins, label: 'Wins' },
                      { html: selectedCheckIn.challenges, label: 'Challenges' },
                      { html: selectedCheckIn.learnings, label: 'Learnings' },
                      { html: selectedCheckIn.tomorrowFocus, label: 'Focus' },
                    ].filter(s => s.html).map((section) => {
                      const el = document.createElement('div');
                      el.innerHTML = section.html!;
                      const items = Array.from(el.querySelectorAll('li'));
                      const lines = items.length > 0
                        ? items.map(li => li.textContent?.trim()).filter(Boolean)
                        : (el.textContent || '').split('\n').map(s => s.trim()).filter(Boolean);
                      if (lines.length === 0) return null;
                      return (
                        <div key={section.label}>
                          <p className="text-sm font-semibold">{section.label}</p>
                          {lines.map((line, i) => (
                            <p key={i} className="text-sm text-[var(--ink-muted)]">
                              {line}
                            </p>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>

        <div className="hidden lg:block">
          <UnscheduledTaskSidebar
            tasks={allTasks}
            goals={goals}
            projects={projects}
            onOpenTask={(task) => openScheduleTask(task)}
          />
        </div>
      </div>
      </div>

      <ScheduleTaskSheet
        key={scheduleTask?.id ?? 'closed'}
        task={scheduleTask}
        defaultDate={scheduleDefaultDate}
        onClose={() => setScheduleTask(null)}
        onSchedule={schedule}
        onUnschedule={unschedule}
        tasks={allTasks}
        onSkipOccurrence={skipOccurrence}
        onRescheduleOccurrence={rescheduleOccurrence}
        onEndSeries={endRecurringFrom}
        onDeleteSeries={deleteTask}
      />
    </div>
  );
}
