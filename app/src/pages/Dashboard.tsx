import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarClock,
  ChevronDown,
  Coffee,
  ListPlus,
  Pencil,
  Plus,
  RefreshCw,
} from 'lucide-react';
import { useDailyLogContext } from '../context/DailyLogContext';
import { useDataVersion } from '../context/DataVersionContext';
import { useGamification } from '../context/GamificationContext';
import { useGoalContext } from '../context/GoalContext';
import { useHabitContext } from '../context/HabitContext';
import { useProjectContext } from '../context/ProjectContext';
import { useTaskContext } from '../context/TaskContext';
import { ProjectAssignmentRow } from '../components/dashboard/ProjectAssignmentRow';
import { TodayAddBar } from '../components/dashboard/TodayAddBar';
import { TodayHero, type HeroTask } from '../components/dashboard/TodayHero';
import { WeekRings } from '../components/dashboard/WeekRings';
import { ExpandableModal } from '../components/common/ExpandableModal';
import { PullToRefreshIndicator } from '../components/common/PullToRefreshIndicator';
import { DashboardSkeleton } from '../components/common/Skeleton';
import { TiptapEditor } from '../components/common/TiptapEditor';
import { useUndo } from '../components/common/UndoToast';
import { PlanYourDay } from '../components/tasks/PlanYourDay';
import { TaskCard } from '../components/tasks/TaskCard';
import { TaskForm } from '../components/tasks/TaskForm';
import { Button } from '../components/ui';
import { usePullToRefresh } from '../hooks/usePullToRefresh';
import { getProjectTaskId, useUnifiedTaskActions } from '../hooks/useUnifiedTaskActions';
import { addLocalDays, getLocalDateString, getScheduledDate, getScheduledStartMinute } from '../lib/dateUtils';
import { askAI } from '../lib/ai';
import { formatAIText } from '../lib/formatAIText';
import { hapticMedium } from '../lib/haptics';
import {
  buildMorningBriefingData,
  getMorningBriefingSystemPrompt,
  readMorningBriefingCache,
  writeMorningBriefingCache,
} from '../lib/morningBriefing';
import {
  getPermissionStatus,
  isNotificationSupported,
  requestPermission,
  sendNotification,
  startDailyPlanningReminder,
} from '../lib/notifications';
import { isOnboardingComplete } from '../lib/onboarding';
import { projectTasksToTasks } from '../lib/mergeProjectTasks';
import { subscribeToPush } from '../lib/pushSubscription';
import { getWeekActivity } from '../lib/weekActivity';
import type {
  ProjectTask,
  RecurrencePattern,
  RecurrenceRule,
  ReminderOffsetMinutes,
  Task,
} from '../types';

const sectionToggleClass =
  'flex min-h-12 w-fit cursor-pointer list-none items-center gap-2 rounded-lg px-3 font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink)]';
const dayToolClass =
  'inline-flex min-h-12 min-w-12 items-center justify-center gap-2 glass rounded-full font-semibold text-[var(--ink)] transition-colors hover:bg-[var(--surface-inset)] sm:px-4';

function formatClock(time: string) {
  return new Date(`2000-01-01T${time}`).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

function BacklogPicker({ tasks, onAdd }: { tasks: Task[]; onAdd: (id: string) => void }) {
  const [expanded, setExpanded] = useState(false);
  const visible = expanded ? tasks : tasks.slice(0, 4);

  if (tasks.length === 0) return null;

  return (
    <details className="group mt-1">
      <summary className={sectionToggleClass}>
        <span>Add from your tasks ({tasks.length})</span>
        <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden="true" />
      </summary>
      <div className="px-3">
        {visible.map((task) => (
          <div key={task.id} className="flex min-h-12 items-center gap-3 border-b border-[var(--rule)] py-2 last:border-0">
            <span className="min-w-0 flex-1 truncate text-sm text-[var(--ink)]">{task.title}</span>
            <button
              type="button"
              onClick={() => onAdd(task.id)}
              className="inline-flex min-h-10 items-center gap-1 rounded-md px-2 text-xs font-semibold text-[var(--action)] hover:bg-[var(--action-soft)]"
            >
              <Plus size={13} />
              Do today
            </button>
          </div>
        ))}
        {tasks.length > 4 && (
          <button
            type="button"
            onClick={() => setExpanded((value) => !value)}
            className="mt-1 min-h-10 text-xs font-semibold text-[var(--action)]"
          >
            {expanded ? 'Show fewer tasks' : `Show ${tasks.length - 4} more`}
          </button>
        )}
      </div>
    </details>
  );
}

export function Dashboard() {
  const navigate = useNavigate();
  const { getRecentLogs } = useDailyLogContext();
  const { refresh } = useDataVersion();
  const {
    tasks,
    getTodaysTasks,
    loading,
    createTask,
    updateTask,
    completeTask,
    uncompleteTask,
    deleteTask,
    restoreTasks,
    carryForwardTasks,
    getSuggestedTasks,
    hasSeenPlanYourDay,
    markPlanYourDaySeen,
  } = useTaskContext();
  const { goals, linkTaskToGoal, unlinkTaskFromGoal, addXPToGoal } = useGoalContext();
  const { habits } = useHabitContext();
  const {
    getTodaysProjectTasks,
    updateTaskStatus,
    updateProjectTask,
    getProject,
    getSubProject,
    subProjects,
    projects,
    getTasksBySubProject,
  } = useProjectContext();
  const { schedule: scheduleUnifiedTask, unschedule: unscheduleUnifiedTask, update: updateUnifiedTask } = useUnifiedTaskActions();
  const { pushUndo } = useUndo();
  const {
    recordTaskCompletion,
    updateStreak,
    checkAndUnlockAchievements,
    recordDailyLogin,
    recordTaskCreated,
    hasClaimedDailyLogin,
    userStats,
  } = useGamification();

  const [isTaskFormOpen, setIsTaskFormOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [isPlanYourDayOpen, setIsPlanYourDayOpen] = useState(false);
  const [isBriefingOpen, setIsBriefingOpen] = useState(false);
  const [morningBriefing, setMorningBriefing] = useState(() => readMorningBriefingCache());
  const [briefingLoading, setBriefingLoading] = useState(false);
  const [briefingError, setBriefingError] = useState('');
  const hasCarriedForward = useRef(false);
  const [showNotifBanner, setShowNotifBanner] = useState(false);
  const [editingProjectTask, setEditingProjectTask] = useState<ProjectTask | null>(null);
  const addInputRef = useRef<HTMLInputElement>(null);
  /** Undo then finish again must not earn the same XP twice. */
  const rewardedToday = useRef(new Set<string>());
  const [projectTaskForm, setProjectTaskForm] = useState({ title: '', description: '' });

  useEffect(() => {
    const status = getPermissionStatus();
    if (status === 'granted') {
      startDailyPlanningReminder(9);
      return;
    }
    if (isNotificationSupported() && status !== 'unsupported') {
      const timer = window.setTimeout(() => setShowNotifBanner(true), 3000);
      return () => window.clearTimeout(timer);
    }
  }, []);

  useEffect(() => {
    if (loading || hasCarriedForward.current) return;
    const initializationTimer = window.setTimeout(() => {
      if (hasCarriedForward.current) return;
      hasCarriedForward.current = true;
      carryForwardTasks();

      if (!hasClaimedDailyLogin()) {
        const result = recordDailyLogin();
        if (result.isNewDay && result.xpEarned > 0) {
          window.setTimeout(() => checkAndUnlockAchievements(), 200);
        }
      }

      if (!hasSeenPlanYourDay() && isOnboardingComplete()) {
        window.setTimeout(() => setIsPlanYourDayOpen(true), 500);
      }
    }, 0);
    return () => window.clearTimeout(initializationTimer);
  }, [
    loading,
    carryForwardTasks,
    hasClaimedDailyLogin,
    recordDailyLogin,
    checkAndUnlockAchievements,
    hasSeenPlanYourDay,
  ]);

  const handlePullRefresh = useCallback(async () => {
    refresh();
  }, [refresh]);
  const { pullDistance, isRefreshing, containerRef } = usePullToRefresh({ onRefresh: handlePullRefresh });

  const allProjectTasks = useMemo(
    () => subProjects.flatMap((subProject) => getTasksBySubProject(subProject.id)),
    [subProjects, getTasksBySubProject],
  );
  const allUnifiedTasks = useMemo(
    () => [...tasks, ...projectTasksToTasks(subProjects, projects, getTasksBySubProject)],
    [tasks, subProjects, projects, getTasksBySubProject],
  );
  const todaysProjectTasks = getTodaysProjectTasks();
  const todaysTasks = getTodaysTasks();
  const todayString = getLocalDateString();

  const completedToday = useMemo(
    () => tasks.filter((task) => task.status === 'Completed'
      && task.completedAt
      && getLocalDateString(new Date(task.completedAt)) === todayString),
    [tasks, todayString],
  );
  const completedProjectToday = useMemo(
    () => allProjectTasks.filter((task) => task.status === 'Done'
      && task.completedAt
      && getLocalDateString(new Date(task.completedAt)) === todayString),
    [allProjectTasks, todayString],
  );

  const pendingRegular = todaysTasks.filter((task) => task.status !== 'Completed');
  const projectTaskById = new Map(todaysProjectTasks.map((task) => [task.id, task]));
  const projectTodayAsTasks = allUnifiedTasks.filter(
    (task) => task.id.startsWith('pt-') && projectTaskById.has(getProjectTaskId(task.id)),
  );
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const pendingRundown = [...pendingRegular, ...projectTodayAsTasks].sort((a, b) => {
    const aStart = getScheduledStartMinute(a);
    const bStart = getScheduledStartMinute(b);
    if (aStart !== null && bStart !== null) return aStart - bStart;
    if (aStart !== null) return -1;
    if (bStart !== null) return 1;
    const aOverdue = a.dueDate ? new Date(a.dueDate) < todayStart : false;
    const bOverdue = b.dueDate ? new Date(b.dueDate) < todayStart : false;
    if (aOverdue !== bOverdue) return aOverdue ? -1 : 1;
    if (a.priority !== b.priority) return a.priority === 'High' ? -1 : 1;
    return a.effort === 'High' ? -1 : 1;
  });

  const pendingIds = new Set(pendingRundown.map((task) => task.id));
  const planBacklogTasks = allUnifiedTasks.filter((task) =>
    task.status !== 'Completed'
    && task.inbox !== true
    && !task.isRecurring
    && !getScheduledDate(task)
    && !pendingIds.has(task.id));
  const suggestedTasks = getSuggestedTasks();
  /** Late project tasks only join Today once planned, so point to them. */
  const lateProjectCount = allUnifiedTasks.filter((task) => (
    task.id.startsWith('pt-')
    && !pendingIds.has(task.id)
    && task.status !== 'Completed'
    && task.dueDate
    && getLocalDateString(new Date(task.dueDate)) < todayString
  )).length;
  const completedCount = completedToday.length + completedProjectToday.length;
  const totalToday = pendingRundown.length + completedCount;
  const nextTask = pendingRundown[0];
  const laterTasks = pendingRundown.slice(1);
  const timedTasks = laterTasks.filter((task) => getScheduledStartMinute(task) !== null);
  const looseTasks = laterTasks.filter((task) => getScheduledStartMinute(task) === null);

  const weekDays = useMemo(() => {
    const days = getWeekActivity(tasks, allProjectTasks);
    // Today's ring always agrees with the big one.
    return days.map((day) => day.date === todayString
      ? { ...day, done: completedCount, missed: totalToday - completedCount }
      : day);
  }, [tasks, allProjectTasks, todayString, completedCount, totalToday]);
  const yesterdayString = getLocalDateString(addLocalDays(new Date(), -1));
  /** The saved streak only resets on the next completion, so ignore a stale one. */
  const streak = userStats.lastActiveDate && userStats.lastActiveDate >= yesterdayString
    ? userStats.currentStreak
    : 0;

  const generateMorningBriefing = useCallback(async (force = false) => {
    if (!force) {
      const cached = readMorningBriefingCache();
      if (cached) {
        setMorningBriefing(cached);
        setBriefingError('');
        return;
      }
    }

    if (!navigator.onLine) {
      setBriefingError('Connect to the internet to generate a new briefing. Today remains available offline.');
      return;
    }

    const briefingData = buildMorningBriefingData({
      tasks: allUnifiedTasks,
      goals,
      habits,
      recentLogs: getRecentLogs(7),
    });

    setBriefingLoading(true);
    setBriefingError('');
    try {
      const result = await askAI(JSON.stringify(briefingData), {
        systemPrompt: getMorningBriefingSystemPrompt(briefingData),
        temperature: 0.4,
        maxRetries: 1,
      });
      const briefing = result.trim();
      if (!briefing) throw new Error('The AI service returned an empty briefing');
      setMorningBriefing(briefing);
      writeMorningBriefingCache(briefing);
    } catch {
      setBriefingError('The morning briefing is unavailable right now. Your planning data is unchanged.');
    } finally {
      setBriefingLoading(false);
    }
  }, [allUnifiedTasks, goals, habits, getRecentLogs]);

  const openMorningBriefing = useCallback(() => {
    setIsBriefingOpen(true);
    void generateMorningBriefing();
  }, [generateMorningBriefing]);

  const handleToggleComplete = useCallback((taskId: string) => {
    const task = tasks.find((candidate) => candidate.id === taskId);
    if (task?.status === 'Completed') {
      uncompleteTask(taskId);
      return;
    }
    hapticMedium();
    completeTask(taskId);
    if (!task) return;

    const previous = {
      status: task.status,
      completedAt: task.completedAt,
      completionLog: task.completionLog,
      streakCount: task.streakCount,
      longestStreak: task.longestStreak,
    };
    pushUndo(`Done: ${task.title}`, () => updateTask(taskId, previous));

    const rewardKey = `${taskId}:${getLocalDateString()}`;
    if (rewardedToday.current.has(rewardKey)) return;
    rewardedToday.current.add(rewardKey);
    recordTaskCompletion(task.category, task.xpValue);
    updateStreak();
    if (task.goalId && !task.isRecurring) addXPToGoal(task.goalId, task.xpValue || 10);
    window.setTimeout(() => checkAndUnlockAchievements(), 100);
  }, [
    tasks,
    uncompleteTask,
    completeTask,
    recordTaskCompletion,
    updateStreak,
    addXPToGoal,
    pushUndo,
    updateTask,
    checkAndUnlockAchievements,
  ]);

  const handleProjectTaskStatus = useCallback((task: ProjectTask, status: ProjectTask['status']) => {
    hapticMedium();
    updateTaskStatus(task.id, status);
    if (status === 'Done') {
      pushUndo(`Done: ${task.title}`, () => updateTaskStatus(task.id, task.status));
    }
  }, [pushUndo, updateTaskStatus]);

  const handleDeleteWithUndo = useCallback((taskId: string) => {
    const task = tasks.find((candidate) => candidate.id === taskId);
    if (!task) return;
    deleteTask(taskId);
    pushUndo(`"${task.title}" deleted`, () => restoreTasks([task]));
  }, [tasks, deleteTask, pushUndo, restoreTasks]);

  /** Without a later date, these tasks come straight back to Today. */
  const staysOnToday = (task: Task) => task.isRecurring
    || task.status === 'Carried Forward'
    || Boolean(task.dueDate && getLocalDateString(new Date(task.dueDate)) <= todayString);

  const rescheduleWithUndo = (taskId: string, destination: 'tomorrow' | 'unscheduled') => {
    const task = allUnifiedTasks.find((candidate) => candidate.id === taskId);
    if (!task) return;
    const previous = {
      scheduledDate: task.scheduledDate,
      scheduledTime: task.scheduledTime,
      durationMinutes: task.durationMinutes,
      scheduledReminderOffsets: task.scheduledReminderOffsets,
      focusedDate: task.focusedDate,
      isFocusedToday: task.isFocusedToday,
      inbox: task.inbox,
    };
    if (destination === 'tomorrow') {
      const scheduled = scheduleUnifiedTask(taskId, {
        date: getLocalDateString(addLocalDays(new Date(), 1)),
        durationMinutes: task.durationMinutes,
      });
      if (!scheduled) return;
    } else {
      unscheduleUnifiedTask(taskId);
    }
    const label = destination === 'unscheduled'
      ? 'Removed from Today'
      : task.isRecurring ? 'Planned for tomorrow' : 'Moved to tomorrow';
    pushUndo(label, () => updateUnifiedTask(taskId, previous));
  };

  const handleQuickAdd = (title: string) => {
    const newTask = createTask(title, '', 'Personal', 'Low', 'Low', false);
    scheduleUnifiedTask(newTask.id, { date: todayString });
    recordTaskCreated();
    window.setTimeout(() => checkAndUnlockAchievements(), 100);
  };

  const handleCreateTask = (data: {
    title: string;
    description: string;
    category: 'Personal' | 'Financial' | 'Professional';
    priority: 'High' | 'Low';
    effort: 'High' | 'Low';
    isRecurring: boolean;
    recurrencePattern?: RecurrencePattern;
    recurrenceRule?: RecurrenceRule;
    specificDays?: number[];
    monthDay?: number;
    goalId?: string;
    dueDate?: Date;
    dueTime?: string;
    dueReminderOffsets?: ReminderOffsetMinutes[];
    addToToday?: boolean;
  }) => {
    const newTask = createTask(
      data.title,
      data.description,
      data.category,
      data.priority,
      data.effort,
      data.isRecurring,
      data.recurrencePattern,
      data.specificDays,
      data.goalId,
      data.dueDate,
      data.monthDay,
      data.dueTime,
      { recurrenceRule: data.recurrenceRule, dueReminderOffsets: data.dueReminderOffsets },
    );
    if (data.goalId) linkTaskToGoal(data.goalId, newTask.id);
    if (data.addToToday) scheduleUnifiedTask(newTask.id, { date: todayString });
    recordTaskCreated();
    window.setTimeout(() => checkAndUnlockAchievements(), 100);
    setIsTaskFormOpen(false);
  };

  const handleUpdateTask = (data: {
    title: string;
    description: string;
    category: 'Personal' | 'Financial' | 'Professional';
    priority: 'High' | 'Low';
    effort: 'High' | 'Low';
    isRecurring: boolean;
    recurrencePattern?: RecurrencePattern;
    recurrenceRule?: RecurrenceRule;
    specificDays?: number[];
    monthDay?: number;
    goalId?: string;
    dueDate?: Date;
    dueTime?: string;
    dueReminderOffsets?: ReminderOffsetMinutes[];
  }) => {
    if (!editingTask) return;
    if (editingTask.goalId && editingTask.goalId !== data.goalId) {
      unlinkTaskFromGoal(editingTask.goalId, editingTask.id);
    }
    if (data.goalId && data.goalId !== editingTask.goalId) {
      linkTaskToGoal(data.goalId, editingTask.id);
    }
    updateTask(editingTask.id, data);
    setEditingTask(null);
    setIsTaskFormOpen(false);
  };

  const handleEditProjectTask = (task: ProjectTask) => {
    setEditingProjectTask(task);
    setProjectTaskForm({ title: task.title, description: task.description || '' });
  };
  const handleSaveProjectTask = () => {
    if (!editingProjectTask || !projectTaskForm.title.trim()) return;
    updateProjectTask(editingProjectTask.id, {
      title: projectTaskForm.title.trim(),
      description: projectTaskForm.description,
    });
    setEditingProjectTask(null);
  };
  const closePlanYourDay = () => {
    markPlanYourDaySeen();
    setIsPlanYourDayOpen(false);
  };

  const toHeroTask = (task: Task): HeroTask => {
    const projectTask = task.id.startsWith('pt-') ? projectTaskById.get(getProjectTaskId(task.id)) : undefined;
    const dueDay = task.dueDate ? getLocalDateString(new Date(task.dueDate)) : null;
    const daysLate = dueDay && dueDay < todayString
      ? Math.round((todayStart.getTime() - new Date(`${dueDay}T00:00:00`).getTime()) / 86_400_000)
      : 0;
    const details = [
      task.scheduledTime ? formatClock(task.scheduledTime) : null,
      task.durationMinutes ? `${task.durationMinutes} min` : null,
      dueDay && !daysLate
        ? `Due ${dueDay === todayString ? 'today' : new Date(task.dueDate!).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}${task.dueTime ? ` at ${formatClock(task.dueTime)}` : ''}`
        : null,
      projectTask
        ? getProject(projectTask.projectId)?.title
        : goals.find((goal) => goal.id === task.goalId)?.title ?? null,
      task.isRecurring ? 'Repeats' : null,
    ].filter((detail): detail is string => Boolean(detail));

    return {
      id: task.id,
      title: projectTask?.title ?? task.title,
      details: details.length ? details : ['Any time today'],
      lateLabel: daysLate ? `${daysLate} day${daysLate === 1 ? '' : 's'} late` : undefined,
      onComplete: () => projectTask ? handleProjectTaskStatus(projectTask, 'Done') : handleToggleComplete(task.id),
      onEdit: () => {
        if (projectTask) {
          handleEditProjectTask(projectTask);
          return;
        }
        setEditingTask(task);
        setIsTaskFormOpen(true);
      },
      onTomorrow: () => rescheduleWithUndo(task.id, 'tomorrow'),
      actions: [
        ...(projectTask || !staysOnToday(task)
          ? [{ label: 'Remove from Today', onSelect: () => rescheduleWithUndo(task.id, 'unscheduled') }]
          : []),
        ...(projectTask ? [{ label: 'Open project', onSelect: () => navigate('/projects') }] : []),
      ],
    };
  };

  const renderRow = (task: Task) => {
    if (!task.id.startsWith('pt-')) {
      return (
        <TaskCard
          key={task.id}
          task={task}
          onToggleComplete={handleToggleComplete}
          onDelete={handleDeleteWithUndo}
          onEdit={(selected) => {
            setEditingTask(selected);
            setIsTaskFormOpen(true);
          }}
          onScheduleTomorrow={(taskId) => rescheduleWithUndo(taskId, 'tomorrow')}
          onRemoveFromToday={(taskId) => rescheduleWithUndo(taskId, 'unscheduled')}
          isInTodayView
        />
      );
    }

    const projectTask = projectTaskById.get(getProjectTaskId(task.id));
    if (!projectTask) return null;
    return (
      <ProjectAssignmentRow
        key={task.id}
        task={projectTask}
        projectName={getProject(projectTask.projectId)?.title}
        subProjectName={getSubProject(projectTask.subProjectId)?.title}
        onAdvanceStatus={(status) => handleProjectTaskStatus(projectTask, status)}
        onEdit={() => handleEditProjectTask(projectTask)}
        onOpenProject={() => navigate('/projects')}
        onRemoveFromToday={() => rescheduleWithUndo(task.id, 'unscheduled')}
      />
    );
  };

  if (loading) return <DashboardSkeleton />;

  const notificationStatus = getPermissionStatus();

  return (
    <div ref={containerRef} className="space-y-6">
      <PullToRefreshIndicator pullDistance={pullDistance} isRefreshing={isRefreshing} />

      <div
        className="stage-light stage-light--today"
        style={{ '--day-share': totalToday ? completedCount / totalToday : 0 } as CSSProperties}
        aria-hidden="true"
      />

      <div className="today-top">
        <header className="today-title">
          <h1 className="page-title">Today</h1>
          <p className="page-note">
            {new Date().toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric' })}
          </p>
        </header>
        <div className="today-tools">
          <button type="button" onClick={openMorningBriefing} aria-label="Morning briefing" title="Morning briefing" className={dayToolClass}>
            <Coffee size={20} aria-hidden="true" />
            <span className="hidden sm:inline">Briefing</span>
          </button>
          <button type="button" onClick={() => setIsPlanYourDayOpen(true)} aria-label="Plan day" title="Plan day" className={dayToolClass}>
            <ListPlus size={20} aria-hidden="true" />
            <span className="hidden sm:inline">Plan day</span>
          </button>
        </div>
        <TodayHero
          task={nextTask ? toHeroTask(nextTask) : undefined}
          done={completedCount}
          total={totalToday}
          onAdd={() => addInputRef.current?.focus()}
          onPlan={() => setIsPlanYourDayOpen(true)}
        />
        <WeekRings days={weekDays} streak={streak} className="today-week glass max-md:hidden" />
        <TodayAddBar inputRef={addInputRef} onAdd={handleQuickAdd} />
      </div>

        {lateProjectCount > 0 && (
          <button
            type="button"
            onClick={() => navigate('/plan?view=projects')}
            className="mt-3 min-h-12 font-semibold text-[var(--danger)] hover:underline"
          >
            {lateProjectCount} project task{lateProjectCount === 1 ? ' is' : 's are'} late. View projects
          </button>
        )}

      <div className="space-y-6">
        <section aria-label="Still to do today">
          <div className={timedTasks.length && looseTasks.length ? 'grid gap-x-8 gap-y-8 lg:grid-cols-2' : ''}>
            {timedTasks.length > 0 && (
              <div>
                <h2 className="section-title mb-2">Later today</h2>
                <div className="panel row-group px-2 py-1">{timedTasks.map(renderRow)}</div>
              </div>
            )}
            {looseTasks.length > 0 && (
              <div>
                <h2 className="section-title mb-2">Any time</h2>
                <div className="panel row-group px-2 py-1">{looseTasks.map(renderRow)}</div>
              </div>
            )}
          </div>

          <BacklogPicker
            tasks={suggestedTasks}
            onAdd={(taskId) => scheduleUnifiedTask(taskId, { date: todayString })}
          />
        </section>

        {completedCount > 0 && (
          <details className="group">
            <summary className={sectionToggleClass}>
              <span>{completedCount} finished</span>
              <ChevronDown className="h-4 w-4 transition-transform group-open:rotate-180" aria-hidden="true" />
            </summary>
            <div className="panel row-group mt-2 px-2 py-1">
              {completedToday.map((task) => (
                <TaskCard
                  key={task.id}
                  task={task}
                  onToggleComplete={handleToggleComplete}
                  onDelete={handleDeleteWithUndo}
                  onEdit={(selected) => {
                    setEditingTask(selected);
                    setIsTaskFormOpen(true);
                  }}
                  isInTodayView
                />
              ))}
              {completedProjectToday.map((task) => (
                <ProjectAssignmentRow
                  key={task.id}
                  task={task}
                  projectName={getProject(task.projectId)?.title}
                  subProjectName={getSubProject(task.subProjectId)?.title}
                  onAdvanceStatus={(status) => handleProjectTaskStatus(task, status)}
                  onEdit={() => handleEditProjectTask(task)}
                  onOpenProject={() => navigate('/projects')}
                  onRemoveFromToday={() => unscheduleUnifiedTask(`pt-${task.id}`)}
                />
              ))}
            </div>
          </details>
        )}
      </div>

      <WeekRings days={weekDays} streak={streak} className="md:hidden" />

      {/* Asking for permission comes after the day itself. */}
      {notificationStatus !== 'unsupported'
        && !(notificationStatus === 'granted' && !showNotifBanner)
        && showNotifBanner && (
          <aside className={`flex items-center justify-between gap-3 rounded-2xl px-6 py-4 ${
            notificationStatus === 'denied'
              ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
              : 'bg-[var(--surface)] text-[var(--ink)]'
          }`}>
            <div>
              <p className="text-sm font-semibold">
                {notificationStatus === 'denied' ? 'Notifications are blocked' : 'Turn on reminders'}
              </p>
              <p className="mt-1 text-sm opacity-80">
                {notificationStatus === 'denied'
                  ? 'Allow notifications in browser site settings.'
                  : 'Get habit and planning reminders when Assisy is closed.'}
              </p>
            </div>
            {notificationStatus === 'default' ? (
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="primary"
                  onClick={async () => {
                    const granted = await requestPermission();
                    if (granted) {
                      startDailyPlanningReminder(9);
                      const reminders = habits
                        .filter((habit) => habit.reminderTime)
                        .map((habit) => ({ name: habit.name, time: habit.reminderTime! }));
                      await subscribeToPush(reminders);
                      await sendNotification('Notifications enabled', { body: 'Your task reminders are ready.' });
                    }
                    setShowNotifBanner(false);
                  }}
                >
                  Enable
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setShowNotifBanner(false)}>Later</Button>
              </div>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => setShowNotifBanner(false)}>Dismiss</Button>
            )}
          </aside>
        )}

      <TaskForm
        isOpen={isTaskFormOpen}
        onSubmit={editingTask ? handleUpdateTask : handleCreateTask}
        onCancel={() => {
          setEditingTask(null);
          setIsTaskFormOpen(false);
        }}
        goals={goals}
        editingTask={editingTask}
        defaultAddToToday
      />

      <PlanYourDay
        isOpen={isPlanYourDayOpen}
        onClose={closePlanYourDay}
        todaysTasks={[...pendingRegular, ...projectTodayAsTasks]}
        suggestedTasks={planBacklogTasks}
        onScheduleToday={(taskId) => scheduleUnifiedTask(taskId, { date: todayString })}
        onUnschedule={unscheduleUnifiedTask}
      />

      <ExpandableModal
        isOpen={isBriefingOpen}
        onClose={() => setIsBriefingOpen(false)}
        title="Morning briefing"
        icon={<Coffee className="h-5 w-5 text-[var(--action)]" aria-hidden="true" />}
        maxWidth="max-w-lg"
        expandable={false}
        footer={(
          <div className="flex items-center justify-between gap-3">
            <p className="text-xs text-[var(--ink-muted)]">
              Uses today&apos;s planning context. Core planning remains available offline.
            </p>
            {morningBriefing && !briefingLoading && (
              <Button
                variant="ghost"
                icon={RefreshCw}
                onClick={() => void generateMorningBriefing(true)}
              >
                Regenerate
              </Button>
            )}
          </div>
        )}
      >
        {() => (
          <div className="min-h-40 px-6 py-6 sm:px-6" aria-live="polite">
            {briefingLoading ? (
              <div role="status" className="flex min-h-28 items-center gap-3 text-[var(--ink-secondary)]">
                <RefreshCw className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
                <span>Preparing your briefing…</span>
              </div>
            ) : briefingError ? (
              <div role="alert" className="rounded-3xl bg-[var(--danger-soft)] p-6 text-[var(--danger)]">
                <p className="text-sm font-semibold">{briefingError}</p>
                <Button className="mt-4" variant="ghost" onClick={() => void generateMorningBriefing(true)}>
                  Try again
                </Button>
              </div>
            ) : morningBriefing ? (
              <div
                className="space-y-2 text-sm leading-relaxed text-[var(--ink-secondary)] [&_li]:my-1 [&_p]:my-2"
                dangerouslySetInnerHTML={{ __html: formatAIText(morningBriefing) }}
              />
            ) : (
              <p className="text-sm text-[var(--ink-secondary)]">
                Generate a briefing to turn today&apos;s tasks, deadlines, goals, habits, and recent energy into a short action plan.
              </p>
            )}
          </div>
        )}
      </ExpandableModal>

      <ExpandableModal
        isOpen={!!editingProjectTask}
        onClose={() => setEditingProjectTask(null)}
        title="Edit project task"
        icon={<Pencil className="h-5 w-5 text-[var(--action)]" />}
        footer={(
          <div className="flex justify-end gap-3">
            <Button variant="ghost" onClick={() => setEditingProjectTask(null)}>Cancel</Button>
            <Button variant="primary" onClick={handleSaveProjectTask}>Save task</Button>
          </div>
        )}
      >
        {(isFullscreen) => {
          if (!editingProjectTask) return null;
          const fields = (
            <>
              <label className="block">
                <span className="mb-1 block text-sm font-medium text-[var(--ink-secondary)]">Title</span>
                <input
                  type="text"
                  value={projectTaskForm.title}
                  onChange={(event) => setProjectTaskForm((current) => ({ ...current, title: event.target.value }))}
                  className="input w-full rounded-md px-4 py-3"
                  autoFocus
                />
              </label>
              <div className={isFullscreen ? 'flex min-h-0 flex-1 flex-col' : ''}>
                <span className="mb-1 block text-sm font-medium text-[var(--ink-secondary)]">Notes</span>
                <TiptapEditor
                  content={projectTaskForm.description}
                  onChange={(description) => setProjectTaskForm((current) => ({ ...current, description }))}
                  placeholder="Add notes, checklist items, or context…"
                />
              </div>
            </>
          );
          const desk = (
            <div className="space-y-4">
              <div>
                <p className="mb-2 text-sm font-medium text-[var(--ink-secondary)]">Status</p>
                <div className="grid grid-cols-3 overflow-hidden rounded-md border border-[var(--rule)]">
                  {(['Backlog', 'In Progress', 'Done'] as const).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => updateTaskStatus(editingProjectTask.id, status)}
                      className={`min-h-12 border-r border-[var(--rule)] px-2 text-xs font-semibold last:border-0 ${
                        editingProjectTask.status === status
                          ? 'bg-[var(--action-soft)] text-[var(--action)]'
                          : 'bg-[var(--surface-raised)] text-[var(--ink-secondary)] hover:bg-[var(--state-hover)]'
                      }`}
                    >
                      {status}
                    </button>
                  ))}
                </div>
              </div>
              <div className="border-t border-[var(--rule)] pt-3 text-sm text-[var(--ink-secondary)]">
                <CalendarClock size={15} className="mr-2 inline text-[var(--action)]" />
                {getProject(editingProjectTask.projectId)?.title}
                {' / '}
                {getSubProject(editingProjectTask.subProjectId)?.title}
              </div>
            </div>
          );

          return isFullscreen ? (
            <div className="flex h-full">
              <div className="flex flex-1 flex-col gap-4 p-8">{fields}</div>
              <aside className="w-80 flex-shrink-0 border-l border-[var(--rule)] bg-[var(--surface)] p-6">{desk}</aside>
            </div>
          ) : (
            <div className="space-y-6 p-6">{fields}{desk}</div>
          );
        }}
      </ExpandableModal>
    </div>
  );
}
