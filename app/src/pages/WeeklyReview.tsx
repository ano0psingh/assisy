import { useMemo, useState, useCallback } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { askAIJson, isAIConfigured } from '../lib/ai';
import { useTaskContext } from '../context/TaskContext';
import { useProjectContext } from '../context/ProjectContext';
import { useGoalContext } from '../context/GoalContext';
import { useHabitContext } from '../context/HabitContext';
import { useDailyLogContext } from '../context/DailyLogContext';
import { useFeed } from '../context/FeedContext';
import { useGamification } from '../context/GamificationContext';
import { projectTasksToTasks } from '../lib/mergeProjectTasks';
import { formatAIText } from '../lib/formatAIText';
import { FEATURES } from '../lib/features';
import { addLocalDays, getLocalDateString } from '../lib/dateUtils';
import { getLevelShare } from '../lib/goalUtils';
import { getDayActivity, getWeekActivity } from '../lib/weekActivity';
import { LevelRing } from '../components/goals/LevelRing';
import { Button } from '../components/ui';
import { WeeklyChallenges } from '../components/gamification/WeeklyChallenges';

interface WeeklyInsight {
  achievements: string[];
  slacked_areas: string[];
  delayed_items: string[];
  energy_pattern: string;
  habit_analysis: string;
  actionable_focus: string[];
  motivational_note: string;
}

/** Seven days ending today, or the seven before those. */
function getWeekRange(weeksAgo = 0): { start: Date; end: Date } {
  const end = addLocalDays(new Date(), -7 * weeksAgo);
  end.setHours(23, 59, 59, 999);
  const start = addLocalDays(end, -6);
  start.setHours(0, 0, 0, 0);
  return { start, end };
}

function isInRange(date: Date | string | undefined, start: Date, end: Date): boolean {
  if (!date) return false;
  // A bare date is a local day. Parsed as is, it would be midnight UTC.
  const d = typeof date === 'string' ? new Date(date.length === 10 ? `${date}T12:00:00` : date) : date;
  return d >= start && d <= end;
}

const CATEGORIES = ['Personal', 'Professional', 'Financial'] as const;

function Meter({ label, count, total }: { label: string; count: number; total: number }) {
  return (
    <div>
      <p className="mb-2 flex justify-between gap-3 font-semibold">
        {label} <span className="tabular-nums">{count}</span>
      </p>
      <div className="meter"><span style={{ width: `${total > 0 ? (count / total) * 100 : 0}%` }} /></div>
    </div>
  );
}

export function WeeklyReview() {
  const { tasks } = useTaskContext();
  const { subProjects, projects, projectTasks, getTasksBySubProject, getProject } = useProjectContext();
  const { getRecentLogs } = useDailyLogContext();
  const { articles } = useFeed();
  const allTasks = useMemo(
    () => [...tasks, ...projectTasksToTasks(subProjects, projects, getTasksBySubProject)],
    [tasks, subProjects, projects, getTasksBySubProject],
  );
  const { goals } = useGoalContext();
  const { habits, getHabitStreak, getHabitLogs } = useHabitContext();
  const { getTotalXP, getTotalLevel, userStats } = useGamification();
  const thisWeek = useMemo(() => getWeekRange(0), []);
  const lastWeek = useMemo(() => getWeekRange(1), []);

  const completedThisWeek = useMemo(
    () => allTasks.filter(t => t.status === 'Completed' && isInRange(t.completedAt, thisWeek.start, thisWeek.end)),
    [allTasks, thisWeek],
  );
  const completedLastWeek = useMemo(
    () => allTasks.filter(t => t.status === 'Completed' && isInRange(t.completedAt, lastWeek.start, lastWeek.end)),
    [allTasks, lastWeek],
  );

  // Counted per day, so repeating tasks count each time and the total matches the bars.
  const week = useMemo(() => getWeekActivity(tasks, projectTasks), [tasks, projectTasks]);
  const weekBefore = useMemo(() => getDayActivity(
    tasks,
    projectTasks,
    Array.from({ length: 7 }, (_, index) => getLocalDateString(addLocalDays(new Date(), index - 13))),
  ), [tasks, projectTasks]);
  const finished = week.reduce((sum, day) => sum + day.done, 0);
  const finishedBefore = weekBefore.reduce((sum, day) => sum + day.done, 0);
  const delta = finished - finishedBefore;
  const busiest = Math.max(1, ...week.map(day => day.done));

  const byCategory = useMemo(() => {
    const dates = new Set(week.map(day => day.date));
    const counts = { Personal: 0, Professional: 0, Financial: 0 };
    for (const task of tasks) {
      if (task.isRecurring) counts[task.category] += (task.completionLog ?? []).filter(date => dates.has(date)).length;
    }
    for (const task of completedThisWeek) {
      if (!task.isRecurring) counts[task.category] += 1;
    }
    return counts;
  }, [week, tasks, completedThisWeek]);

  const [aiInsight, setAiInsight] = useState<WeeklyInsight | string | null>(null);
  const [aiLoading, setAiLoading] = useState(false);

  const generateInsight = useCallback(async () => {
    if (aiLoading) return;
    setAiLoading(true);
    try {
      if (!isAIConfigured()) {
        setAiInsight('AI is not configured on the server.');
        return;
      }

      const now = new Date();
      const recentLogs = getRecentLogs(7);
      const dailyCheckIns = recentLogs.map(log => ({
        date: log.date,
        energyLevel: log.energyLevel,
        wins: log.wins,
        challenges: log.challenges,
        learnings: log.learnings,
        tomorrowFocus: log.tomorrowFocus,
      }));

      const overdueTasks = allTasks
        .filter(t => t.status === 'Pending' && t.dueDate && new Date(t.dueDate) < now)
        .map(t => ({ title: t.title, dueDate: t.dueDate }));

      const carriedForwardCount = allTasks.filter(t => t.status === 'Carried Forward').length;

      const delayedTasks = allTasks
        .filter(t => t.dueDate && isInRange(t.dueDate, thisWeek.start, thisWeek.end) && t.status !== 'Completed')
        .map(t => ({ title: t.title, dueDate: t.dueDate }));

      const brokenStreaks = habits
        .filter(h => {
          const streak = getHabitStreak(h.id);
          if (streak !== 0) return false;
          const allLogs = getHabitLogs(h.id, 365);
          return allLogs.some(l => l.date < getLocalDateString(thisWeek.start));
        })
        .map(h => h.name);

      const weekData = {
        tasksCompleted: completedThisWeek.length,
        tasksLastWeek: completedLastWeek.length,
        tasksByCategory: {
          Personal: completedThisWeek.filter(t => t.category === 'Personal').length,
          Financial: completedThisWeek.filter(t => t.category === 'Financial').length,
          Professional: completedThisWeek.filter(t => t.category === 'Professional').length,
        },
        highPriorityDone: completedThisWeek.filter(t => t.priority === 'High').length,
        pendingTasks: tasks.filter(t => t.status === 'Pending').length,
        streak: userStats.currentStreak,
        level: getTotalLevel(),
        xp: getTotalXP(),
        activeGoals: goals.filter(g => g.status === 'Active').map(g => ({ title: g.title, progress: g.progress })),
        habits: habits.map(h => ({ name: h.name, streak: getHabitStreak(h.id), logs7d: getHabitLogs(h.id, 7).filter(l => l.value > 0).length })),
        dailyCheckIns,
        overdueTasks,
        carriedForwardTasks: carriedForwardCount,
        delayedTasks,
        brokenStreaks,
      };

      const prompt = `You are a supportive but honest productivity coach. Based on this user's weekly data including their daily check-ins, provide a detailed weekly review.

WEEKLY DATA:
${JSON.stringify(weekData, null, 2)}

Respond ONLY with valid JSON matching this exact schema:
{
  "achievements": ["specific things accomplished with numbers"],
  "slacked_areas": ["where consistency dropped or tasks were skipped"],
  "delayed_items": ["tasks/goals that fell behind schedule"],
  "energy_pattern": "observation about energy levels through the week",
  "habit_analysis": "which habits were maintained vs dropped",
  "actionable_focus": ["3 specific things to focus on next week"],
  "motivational_note": "a brief encouraging message"
}`;

      const result = await askAIJson<WeeklyInsight>(prompt, { temperature: 0.5 });
      setAiInsight(result);
    } catch (e) {
      const msg = e instanceof Error ? e.message : 'Unknown';
      if (typeof e === 'object' && e !== null && 'message' in e) {
        setAiInsight(`Error: ${msg}`);
      } else {
        setAiInsight(`Error: ${msg}`);
      }
    } finally {
      setAiLoading(false);
    }
  }, [aiLoading, completedThisWeek, completedLastWeek, tasks, allTasks, thisWeek, userStats, getTotalLevel, getTotalXP, goals, habits, getHabitStreak, getHabitLogs, getRecentLogs]);

  /** Same count as the Tasks page: Inbox items are not on the list yet. */
  const pendingCount = tasks.filter(t => t.status !== 'Completed' && t.inbox !== true).length;

  const activeGoals = useMemo(() => goals.filter(g => g.status === 'Active'), [goals]);

  // Project breakdown: tasks completed this week by project
  const projectCompletedThisWeek = useMemo(
    () => projectTasks.filter(
      t => t.status === 'Done' && t.completedAt && isInRange(t.completedAt, thisWeek.start, thisWeek.end)
    ),
    [projectTasks, thisWeek],
  );
  const byProject = useMemo(() => {
    const map = new Map<string, { title: string; count: number }>();
    projectCompletedThisWeek.forEach(t => {
      const project = getProject(t.projectId);
      const title = project?.title ?? 'Project';
      const cur = map.get(t.projectId);
      map.set(t.projectId, { title, count: (cur?.count ?? 0) + 1 });
    });
    return Array.from(map.entries()).map(([id, v]) => ({ projectId: id, ...v }));
  }, [projectCompletedThisWeek, getProject]);

  // Feed summary: articles read/bookmarked this week
  const feedSummary = useMemo(() => {
    const weekStart = thisWeek.start.getTime();
    const weekEnd = thisWeek.end.getTime();
    const inWeek = (d: string | null) => {
      if (!d) return false;
      const t = new Date(d).getTime();
      return t >= weekStart && t <= weekEnd;
    };
    const read = articles.filter(a => a.read && (inWeek(a.published_at ?? null) || inWeek(a.created_at)));
    const bookmarked = articles.filter(a => a.bookmarked && (inWeek(a.published_at ?? null) || inWeek(a.created_at)));
    const recentRead = read.slice(0, 3).map(a => a.title || 'Untitled');
    return { readCount: read.length, bookmarkedCount: bookmarked.length, recentTitles: recentRead };
  }, [articles, thisWeek]);

  // Rule-based actionable insights (no AI)
  const ruleBasedInsights = useMemo(() => {
    const bullets: string[] = [];
    if (pendingCount > 8) {
      bullets.push(`You have ${pendingCount} tasks to do. Pick your top 3 for tomorrow.`);
    }
    if (delta < 0 && completedThisWeek.length > 0) {
      bullets.push('Fewer tasks completed than last week – small steps still count. Focus on one win tomorrow.');
    }
    if (byCategory.Personal > 0 && byCategory.Professional === 0 && tasks.some(t => t.category === 'Professional')) {
      bullets.push('No professional tasks completed this week – add one high-impact item for next week.');
    }
    const perfectHabits = habits.filter(h => {
      const weekLogs = (h.logs || []).filter(
        log => log.value > 0 && isInRange(log.date, thisWeek.start, thisWeek.end)
      );
      const uniqueDays = new Set(weekLogs.map(l => l.date)).size;
      return uniqueDays >= 7;
    });
    if (perfectHabits.length > 0) {
      bullets.push(`Great week for ${perfectHabits.map(h => h.name).join(', ')} – keep it up!`);
    }
    if (activeGoals.some(g => g.progress >= 90)) {
      const nearlyDone = activeGoals.filter(g => g.progress >= 90);
      bullets.push(`${nearlyDone.map(g => g.title).join(', ')} ${nearlyDone.length === 1 ? 'is' : 'are'} almost there – one more push!`);
    }
    if (bullets.length === 0) {
      bullets.push('Review your goals and plan 1–2 key tasks for next week.');
    }
    return bullets;
  }, [pendingCount, delta, completedThisWeek, byCategory, tasks, habits, thisWeek, activeGoals]);


  return (
    <div className="space-y-8">
      <h2 className="sr-only">Review</h2>
      <div className="grid items-start gap-3 md:gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <section className="panel p-6 md:p-8">
          <h3 className="text-2xl md:text-[2rem]">You finished {finished} {finished === 1 ? 'task' : 'tasks'}</h3>
          <p className="mt-2 text-[var(--ink-muted)]">
            {delta === 0
              ? 'The same as the week before.'
              : `That's ${Math.abs(delta)} ${delta > 0 ? 'more' : 'fewer'} than the week before.`}
          </p>
          <ol className="mt-8 flex gap-2 md:gap-6" aria-label="Tasks finished each day">
            {week.map((day, index) => {
              const isToday = index === week.length - 1;
              const date = new Date(`${day.date}T12:00:00`);
              return (
                <li key={day.date} className="flex h-56 flex-1 flex-col items-center justify-end gap-2 md:h-72">
                  <span className="font-bold tabular-nums">{day.done}</span>
                  <span className="day-bar w-full max-w-16" data-today={isToday} style={{ height: `${(day.done / busiest) * 76}%` }} />
                  <span className={`text-sm font-semibold ${isToday ? '' : 'text-[var(--ink-muted)]'}`}>
                    {isToday ? 'Today' : date.toLocaleDateString(undefined, { weekday: 'short' })}
                  </span>
                </li>
              );
            })}
          </ol>
        </section>

        <div className="grid gap-3 md:gap-6">
          <section className="panel p-6 md:p-6">
            <h3 className="flex justify-between gap-3 text-lg">
              Streak <span className="tabular-nums text-[var(--action)]">{userStats.currentStreak} {userStats.currentStreak === 1 ? 'day' : 'days'}</span>
            </h3>
            <p className="mt-1 text-[var(--ink-muted)]">
              {userStats.longestStreak > userStats.currentStreak
                ? `Your longest is ${userStats.longestStreak} days.`
                : userStats.currentStreak > 1 ? 'This is your longest yet.' : 'Finish something today to get going.'}
            </p>
          </section>
          <section className="panel space-y-4 p-6 md:p-6">
            <h3 className="text-lg">Where the work went</h3>
            {CATEGORIES.map(label => <Meter key={label} label={label} count={byCategory[label]} total={finished} />)}
          </section>
        </div>
      </div>

      <WeeklyChallenges />

      <div className="grid items-start gap-8 lg:grid-cols-2 lg:gap-6">
        <section>
          <h2 className="section-title mb-3">Habits</h2>
          <ul className="panel px-6 py-2 md:px-6">
            {habits.length === 0 && <li className="py-4 text-[var(--ink-muted)]">No habits yet.</li>}
            {habits.map(habit => {
              const logs = new Map(getHabitLogs(habit.id, 7).map(log => [log.date, log.value]));
              const days = week.map(day => ({ date: day.date, done: (logs.get(day.date) ?? 0) >= (habit.dailyTarget || 1) }));
              return (
                <li key={habit.id} className="flex items-center justify-between gap-4 border-b border-[var(--rule)] py-4 last:border-b-0">
                  <div className="min-w-0">
                    <p className="font-semibold leading-snug">{habit.name}</p>
                    <p className="mt-1 text-sm text-[var(--ink-muted)]">{days.filter(day => day.done).length} of 7 days</p>
                  </div>
                  <div className="flex shrink-0 gap-2" aria-hidden="true">
                    {days.map(day => <span key={day.date} className="day-dot" data-done={day.done} />)}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section>
          <h2 className="section-title mb-3">Goals</h2>
          <ul className="panel px-6 py-2 md:px-6">
            {activeGoals.length === 0 && <li className="py-4 text-[var(--ink-muted)]">No active goals.</li>}
            {activeGoals.map(goal => (
              <li key={goal.id} className="flex items-center gap-4 border-b border-[var(--rule)] py-3 last:border-b-0">
                <LevelRing level={goal.level} value={getLevelShare(goal)} size="sm" />
                <div className="min-w-0">
                  <p className="font-semibold leading-snug">{goal.title}</p>
                  <p className="mt-1 text-sm tabular-nums text-[var(--ink-muted)]">{goal.currentLevelXP} of {goal.xpToNextLevel} XP</p>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {byProject.length > 0 && (
        <section>
          <h2 className="section-title mb-3">Projects</h2>
          <div className="panel grid gap-6 p-6 md:grid-cols-2 md:p-6">
            {byProject.map(({ projectId, title, count }) => (
              <Meter key={projectId} label={title} count={count} total={projectCompletedThisWeek.length} />
            ))}
          </div>
        </section>
      )}

      {/* ── 4b. FEED SUMMARY ────────────────────────── */}
      {FEATURES.feed && <div>
        <h2 className="section-title mb-3">
          Feed this week
        </h2>
        <div className={'panel p-6'}>
          <div className="flex flex-wrap items-center gap-3">
            <span className={`text-sm text-[var(--ink-secondary)]`}>
              Read <strong className={'text-[var(--ink)]'}>{feedSummary.readCount}</strong>
            </span>
            <span className={'text-[var(--ink-disabled)]'}>·</span>
            <span className={`text-sm text-[var(--ink-secondary)]`}>
              Bookmarked <strong className={'text-[var(--ink)]'}>{feedSummary.bookmarkedCount}</strong>
            </span>
          </div>
          {feedSummary.recentTitles.filter(Boolean).length > 0 && (
            <p className={`text-xs mt-2 truncate max-w-full text-[var(--ink-muted)]`}>
              Recent: {feedSummary.recentTitles.filter(Boolean).join(' · ')}
            </p>
          )}
        </div>
      </div>}

      {/* ── 4c. QUICK INSIGHTS (rule-based) ──────────── */}
      <div>
        <h2 className="section-title mb-3">
          Worth knowing
        </h2>
        <div className={'panel p-6'}>
          <ul className="space-y-2">
            {ruleBasedInsights.map((text, i) => (
              <li key={i} className="max-w-prose text-[var(--ink-secondary)]">{text}
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* ── 5. AI WEEKLY INSIGHT ────────────── */}
      <div>
        <h2 className="section-title mb-3">
          AI Coach
        </h2>

        <div className="panel p-6 md:p-8">
          {aiInsight && typeof aiInsight === 'object' ? (
            <div className="space-y-6">
              {aiInsight.motivational_note && <p className="max-w-prose text-xl font-bold leading-snug">{aiInsight.motivational_note}</p>}
              <div className="grid gap-6 md:grid-cols-2 md:gap-x-10">
                {([
                  ['What went well', aiInsight.achievements],
                  ['Where it slipped', aiInsight.slacked_areas],
                  ['Running late', aiInsight.delayed_items],
                  ['Energy', aiInsight.energy_pattern],
                  ['Habits', aiInsight.habit_analysis],
                  ['Focus on next', aiInsight.actionable_focus],
                ] as const).filter(([, content]) => content?.length > 0).map(([title, content]) => (
                  <div key={title}>
                    <h3 className="font-bold">{title}</h3>
                    <ul className="mt-2 space-y-2 text-[var(--ink-secondary)]">
                      {(typeof content === 'string' ? [content] : content).map((item, i) => <li key={i}>{item}</li>)}
                    </ul>
                  </div>
                ))}
              </div>
            </div>
          ) : aiInsight ? (
            <div
              className="space-y-1 text-[var(--ink-secondary)]"
              dangerouslySetInnerHTML={{ __html: formatAIText(aiInsight as string) }}
            />
          ) : (
            <p className="text-[var(--ink-muted)]">Get a read on your week, and what to focus on next.</p>
          )}
          <Button icon={aiLoading ? Loader2 : Sparkles} onClick={generateInsight} disabled={aiLoading} className="mt-6">
            {aiLoading ? 'Reading your week…' : aiInsight ? 'Run it again' : 'Review my week'}
          </Button>
        </div>
      </div>
    </div>
  );
}
