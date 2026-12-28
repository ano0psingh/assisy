import { useMemo, useState, useCallback } from 'react';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { TrendingUp, Target, Sparkles, Activity, BarChart3, Loader2 } from 'lucide-react';
import { useTaskContext } from '../context/TaskContext';
import { useHabitContext } from '../context/HabitContext';
import { useGoalContext } from '../context/GoalContext';
import { useProjectContext } from '../context/ProjectContext';
import { useGamification } from '../context/GamificationContext';
import { SkillTreeViz } from '../components/gamification/SkillTreeViz';
import { askAIJson } from '../lib/ai';
import { isExtraAIEnabled } from '../lib/features';
import { projectTasksToTasks } from '../lib/mergeProjectTasks';
import { getLocalDateString } from '../lib/dateUtils';

const TOOLTIP = {
  cursor: { fill: 'var(--state-hover)' },
  contentStyle: { background: 'var(--surface-raised)', border: 0, borderRadius: 16, color: 'var(--ink)' },
  itemStyle: { color: 'var(--ink)' },
};

export function Stats() {
  const { tasks } = useTaskContext();
  const { habits, getHabitLogs } = useHabitContext();
  const { goals } = useGoalContext();
  const { subProjects, projects, getTasksBySubProject } = useProjectContext();
  const { 
    userStats, 
    getUnlockedAchievements,
  } = useGamification();

  const allTasks = useMemo(
    () => [...tasks, ...projectTasksToTasks(subProjects, projects, getTasksBySubProject)],
    [tasks, subProjects, projects, getTasksBySubProject],
  );
  
  const completedTasks = allTasks.filter(t => t.status === 'Completed');
  const pendingTasks = allTasks.filter(t => t.status !== 'Completed');
  
  const personalTasks = completedTasks.filter(t => t.category === 'Personal');
  const financialTasks = completedTasks.filter(t => t.category === 'Financial');
  const professionalTasks = completedTasks.filter(t => t.category === 'Professional');
  
  const unlockedAchievements = getUnlockedAchievements();

  // Weekly completion rate
  const weeklyStats = useMemo(() => {
    const now = new Date();
    const weekStart = new Date(now);
    weekStart.setDate(weekStart.getDate() - weekStart.getDay() + 1);
    weekStart.setHours(0, 0, 0, 0);
    const completedThisWeek = completedTasks.filter(t => t.completedAt && new Date(t.completedAt) >= weekStart);
    const totalThisWeek = allTasks.filter(t => new Date(t.createdAt) >= weekStart || (t.completedAt && new Date(t.completedAt) >= weekStart));
    const rate = totalThisWeek.length > 0 ? Math.round((completedThisWeek.length / totalThisWeek.length) * 100) : 0;
    return { completed: completedThisWeek.length, total: totalThisWeek.length, rate };
  }, [allTasks, completedTasks]);

  // Most productive time of day
  const productiveTime = useMemo(() => {
    const hours: Record<string, number> = {};
    completedTasks.forEach(t => {
      if (!t.completedAt) return;
      const h = new Date(t.completedAt).getHours();
      const bucket = h < 6 ? 'Night (12-6 AM)' : h < 12 ? 'Morning (6 AM-12 PM)' : h < 18 ? 'Afternoon (12-6 PM)' : 'Evening (6 PM-12 AM)';
      hours[bucket] = (hours[bucket] ?? 0) + 1;
    });
    const sorted = Object.entries(hours).sort(([, a], [, b]) => b - a);
    return sorted.length > 0 ? { time: sorted[0][0], count: sorted[0][1], breakdown: sorted } : null;
  }, [completedTasks]);

  // Habit streak alerts
  const habitAlerts = useMemo(() => {
    const todayStr = new Date().toDateString();
    return habits.filter(h => {
      if (h.streakCount <= 0) return false;
      if (h.lastCompletedDate && new Date(h.lastCompletedDate).toDateString() === todayStr) return false;
      return true;
    });
  }, [habits]);

  // Chart data: last 14 days completions
  const weeklyTrendData = useMemo(() => {
    const days: { date: string; completed: number; label: string }[] = [];
    for (let i = 13; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      d.setHours(0, 0, 0, 0);
      const dateStr = getLocalDateString(d);
      const dayEnd = new Date(d);
      dayEnd.setHours(23, 59, 59, 999);
      const count = completedTasks.filter(t => {
        if (!t.completedAt) return false;
        const completed = new Date(t.completedAt);
        return completed >= d && completed <= dayEnd;
      }).length;
      days.push({
        date: dateStr,
        completed: count,
        label: d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
      });
    }
    return days;
  }, [completedTasks]);

  // Habit completion count per day (how many habits done each day)
  const habitChartData = useMemo(() => {
    if (habits.length === 0) return [];
    const dayLabels = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const weekStart = new Date();
    const day = weekStart.getDay();
    const monOffset = day === 0 ? -6 : 1 - day;
    weekStart.setDate(weekStart.getDate() + monOffset);
    weekStart.setHours(0, 0, 0, 0);
    const points: { day: string; done: number; total: number }[] = [];
    for (let i = 0; i < 7; i++) {
      const d = new Date(weekStart);
      d.setDate(weekStart.getDate() + i);
      const dateStr = getLocalDateString(d);
      let done = 0;
      habits.forEach(h => {
        const logs = getHabitLogs(h.id, 14);
        const val = logs.find(l => l.date === dateStr)?.value ?? 0;
        const target = h.dailyTarget || 1;
        if (val >= target) done++;
      });
      points.push({ day: dayLabels[i], done, total: habits.length });
    }
    return points;
  }, [habits, getHabitLogs]);

  // AI Deep Analysis
  interface AIAnalysis {
    trends: string[];
    predictions: string[];
    comparisons: string[];
    patterns: string[];
    actionable: string[];
  }

  const AI_CACHE_KEY = 'assisy-ai-stats-analysis';

  const getCachedAnalysis = useCallback((): AIAnalysis | null => {
    try {
      const raw = localStorage.getItem(AI_CACHE_KEY);
      if (!raw) return null;
      const { date, data } = JSON.parse(raw);
      if (date === getLocalDateString()) return data as AIAnalysis;
    } catch { /* ignore */ }
    return null;
  }, []);

  const [aiAnalysis, setAiAnalysis] = useState<AIAnalysis | null>(getCachedAnalysis);
  const [aiLoading, setAiLoading] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const generateAIAnalysis = useCallback(async () => {
    setAiLoading(true);
    setAiError(null);
    try {
      const now = new Date();

      // Weekly completion rates for last 4 weeks
      const weeklyRates: { week: string; completed: number; total: number; rate: number }[] = [];
      for (let w = 3; w >= 0; w--) {
        const wStart = new Date(now);
        wStart.setDate(wStart.getDate() - wStart.getDay() + 1 - w * 7);
        wStart.setHours(0, 0, 0, 0);
        const wEnd = new Date(wStart);
        wEnd.setDate(wEnd.getDate() + 6);
        wEnd.setHours(23, 59, 59, 999);
        const wCompleted = completedTasks.filter(t => t.completedAt && new Date(t.completedAt) >= wStart && new Date(t.completedAt) <= wEnd).length;
        const wTotal = allTasks.filter(t => (new Date(t.createdAt) >= wStart && new Date(t.createdAt) <= wEnd) || (t.completedAt && new Date(t.completedAt) >= wStart && new Date(t.completedAt) <= wEnd)).length;
        weeklyRates.push({
          week: `${wStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} - ${wEnd.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`,
          completed: wCompleted,
          total: wTotal,
          rate: wTotal > 0 ? Math.round((wCompleted / wTotal) * 100) : 0,
        });
      }

      // Habit consistency over last 30 days
      const habitConsistency = habits.map(h => {
        const logs = getHabitLogs(h.id, 30);
        const target = h.dailyTarget || 1;
        const daysCompleted = logs.filter(l => l.value >= target).length;
        return { name: h.name, streak: h.streakCount, daysCompleted, rate: Math.round((daysCompleted / 30) * 100) };
      });

      // Goal progress
      const activeGoals = goals.filter(g => g.status === 'Active');
      const goalProgress = activeGoals.map(g => ({
        title: g.title,
        level: g.level,
        progress: g.progress,
        milestonesCompleted: g.milestones.filter(m => m.isCompleted).length,
        milestonesTotal: g.milestones.length,
      }));

      // Tasks by category and priority
      const byCategory = { Personal: personalTasks.length, Financial: financialTasks.length, Professional: professionalTasks.length };
      const byPriority = { High: completedTasks.filter(t => t.priority === 'High').length, Low: completedTasks.filter(t => t.priority === 'Low').length };

      const statsPayload = {
        totalCompleted: completedTasks.length,
        totalPending: pendingTasks.length,
        byCategory,
        byPriority,
        weeklyRates,
        habitConsistency,
        goalProgress,
        streaks: { current: userStats.currentStreak, longest: userStats.longestStreak, loginStreak: userStats.dailyLoginStreak },
        productiveTime: productiveTime ? { peak: productiveTime.time, count: productiveTime.count } : null,
        totalXP: userStats.totalXPEarned,
        daysActive: userStats.totalDaysActive,
        productiveDays: userStats.productiveDays,
        perfectDays: userStats.perfectDays,
      };

      const result = await askAIJson<AIAnalysis>(
        `You are a productivity analyst. Provide a deep analysis of this user's patterns. Stats: ${JSON.stringify(statsPayload)}. Respond with JSON: {"trends": [string], "predictions": [string], "comparisons": [string], "patterns": [string], "actionable": [string]}. Each array should have 2-4 concise bullet points.`,
      );

      setAiAnalysis(result);
      localStorage.setItem(AI_CACHE_KEY, JSON.stringify({ date: getLocalDateString(), data: result }));
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Failed to generate analysis');
    } finally {
      setAiLoading(false);
    }
  }, [completedTasks, allTasks, pendingTasks, habits, getHabitLogs, goals, personalTasks, financialTasks, professionalTasks, userStats, productiveTime]);

  const analysisSections = useMemo(() => {
    if (!aiAnalysis) return [];
    return [
      { key: 'trends', title: 'Trends', items: aiAnalysis.trends, icon: TrendingUp },
      { key: 'predictions', title: 'Predictions', items: aiAnalysis.predictions, icon: Sparkles },
      { key: 'comparisons', title: 'Comparisons', items: aiAnalysis.comparisons, icon: BarChart3 },
      { key: 'patterns', title: 'Patterns', items: aiAnalysis.patterns, icon: Activity },
      { key: 'actionable', title: 'Actionable Items', items: aiAnalysis.actionable, icon: Target },
    ].filter(s => s.items && s.items.length > 0);
  }, [aiAnalysis]);

  return (
    <div className="space-y-8">
      <SkillTreeViz />

      {/* AI Deep Analysis */}
      {isExtraAIEnabled() && (
        <div className="panel p-4 sm:p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className={`text-sm font-semibold flex items-center gap-2 text-[var(--ink-secondary)]`}>
              <Sparkles size={14} className="text-[var(--action)]" /> AI analysis
            </h2>
            <button
              onClick={generateAIAnalysis}
              disabled={aiLoading}
              className={`flex items-center gap-2 px-3 py-2 rounded-sm text-xs font-medium transition-colors ${
                aiLoading
                  ? 'bg-[var(--surface-subtle)] text-[var(--ink-muted)] cursor-not-allowed'
                  : 'bg-[var(--action-soft)] text-[var(--action)] hover:bg-[var(--selected)]'
              }`}
            >
              {aiLoading ? <><Loader2 size={12} className="animate-spin" /> Analyzing...</> : <><Sparkles size={12} /> Generate Analysis</>}
            </button>
          </div>

          {aiError && (
            <div className={`p-3 rounded-md text-sm mb-4 bg-[var(--danger-soft)] border border-[var(--danger)] text-[var(--danger)]`}>
              {aiError}
            </div>
          )}

          {analysisSections.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {analysisSections.map(({ key, title, items, icon: Icon }) => (
                <div key={key} className={`p-4 rounded-md bg-[var(--surface)] border border-[var(--rule)]`}>
                  <div className="flex items-center gap-2 mb-3">
                    <Icon size={16} className="text-[var(--ink-muted)]" aria-hidden="true" />
                    <h3 className="font-bold">{title}</h3>
                  </div>
                  <ul className="space-y-2">
                    {items.map((item, i) => (
                      <li key={i} className={`text-sm leading-relaxed flex gap-2 text-[var(--ink-secondary)]`}>
                        {item}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          ) : !aiLoading && (
            <p className={`text-sm text-center py-6 text-[var(--ink-muted)]`}>
              Click "Generate Analysis" to get AI-powered insights about your productivity patterns.
            </p>
          )}
        </div>
      )}

      {/* Weekly Performance */}
      <section>
        <h2 className="section-title mb-3">Weekly metrics</h2>
        <div className="panel grid gap-8 p-6 sm:grid-cols-3 md:p-8">
          <div>
            <h3 className="font-semibold text-[var(--ink-muted)]">Done this week</h3>
            <p className="big-number mt-2 text-4xl">{weeklyStats.rate}%</p>
            <div className="meter mt-3"><span style={{ width: `${weeklyStats.rate}%` }} /></div>
            <p className="mt-2 text-sm text-[var(--ink-muted)]">{weeklyStats.completed} of {weeklyStats.total} tasks</p>
          </div>
          <div>
            <h3 className="font-semibold text-[var(--ink-muted)]">Best time of day</h3>
            <p className="mt-2 text-2xl font-bold">{productiveTime ? productiveTime.time.split(' ')[0] : 'Not known yet'}</p>
            <p className="mt-2 text-sm text-[var(--ink-muted)]">
              {productiveTime ? `${productiveTime.count} tasks finished then` : 'Finish a few tasks to find out'}
            </p>
          </div>
          <div>
            <h3 className="font-semibold text-[var(--ink-muted)]">Habit streaks</h3>
            <p className="mt-2 text-2xl font-bold">
              {habits.length === 0 ? 'No habits yet' : habitAlerts.length > 0 ? `${habitAlerts.length} to keep alive` : 'All safe today'}
            </p>
            {habitAlerts.length > 0 && <p className="mt-2 text-sm text-[var(--ink-muted)]">{habitAlerts.map(h => h.name).join(', ')}</p>}
          </div>
        </div>
      </section>

      <section>
        <h2 className="section-title mb-3">Last 14 days</h2>
        <div className="panel h-64 p-6 md:p-8">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={weeklyTrendData} margin={{ top: 4, right: 0, left: -28, bottom: 0 }}>
              <XAxis dataKey="label" tickFormatter={(label: string) => label.split(' ').at(-1) ?? label} tick={{ fontSize: 13, fill: 'var(--ink-muted)' }} axisLine={false} tickLine={false} />
              <YAxis allowDecimals={false} tick={{ fontSize: 13, fill: 'var(--ink-muted)' }} axisLine={false} tickLine={false} />
              <Tooltip {...TOOLTIP} formatter={(value) => [value ?? 0, 'Finished']} />
              <Bar dataKey="completed" fill="var(--ring-fill)" radius={8} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {habits.length > 0 && (
        <section>
          <h2 className="section-title mb-3">Habits this week</h2>
          <div className="panel h-64 p-6 md:p-8">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={habitChartData} margin={{ top: 4, right: 0, left: -28, bottom: 0 }}>
                <XAxis dataKey="day" tick={{ fontSize: 13, fill: 'var(--ink-muted)' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, habits.length]} allowDecimals={false} tick={{ fontSize: 13, fill: 'var(--ink-muted)' }} axisLine={false} tickLine={false} />
                <Tooltip {...TOOLTIP} formatter={(value) => [`${value} of ${habits.length}`, 'Habits']} />
                <Bar dataKey="done" fill="var(--ring-fill)" radius={8} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      <section>
        <h2 className="section-title mb-3">All time</h2>
        <dl className="panel grid grid-cols-2 gap-x-6 gap-y-6 p-6 md:grid-cols-4 md:p-8">
          {[
            ['Tasks finished', userStats.totalTasksCompleted],
            ['Longest streak', `${userStats.longestStreak} ${userStats.longestStreak === 1 ? 'day' : 'days'}`],
            ['Days active', userStats.totalDaysActive],
            ['Achievements', unlockedAchievements.length],
            ['Days planned', userStats.totalDaysPlanned],
            ['Perfect days', userStats.perfectDays],
            ['Early starts', userStats.earlyBirdCount],
            ['Late nights', userStats.nightOwlCount],
          ].map(([label, value]) => (
            <div key={label} className="flex flex-col-reverse gap-2">
              <dt className="text-sm text-[var(--ink-muted)]">{label}</dt>
              <dd className="big-number text-3xl">{value}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  );
}
