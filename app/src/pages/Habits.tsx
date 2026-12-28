import { useState, useMemo, useCallback } from 'react';
import { Plus, BookOpen, Zap, Sparkles, Loader2, AlertTriangle } from 'lucide-react';
import { useHabitContext } from '../context/HabitContext';
import { useGoalContext } from '../context/GoalContext';
import { useGamification } from '../context/GamificationContext';
import { useDataVersion } from '../context/DataVersionContext';
import { usePullToRefresh } from '../hooks/usePullToRefresh';
import { PullToRefreshIndicator } from '../components/common/PullToRefreshIndicator';
import { useDailyLogContext } from '../context/DailyLogContext';
import { HabitCard } from '../components/habits/HabitCard';
import { HabitForm } from '../components/habits/HabitForm';
import { DailyCheckIn } from '../components/habits/DailyCheckIn';
import { ContributionGraph } from '../components/habits/ContributionGraph';
import { BodyMetrics } from '../components/habits/BodyMetrics';
import { Ring } from '../components/ui/Ring';
import { useUndo } from '../components/common/UndoToast';
import { useBulkSelection } from '../hooks/useBulkSelection';
import { BulkActionBar } from '../components/common/BulkActionBar';
import { BulkEditMenu, type BulkEditField } from '../components/common/BulkEditMenu';
import { SelectButton } from '../components/common/SelectionControls';
import { Button } from '../components/ui';
import { useFocusHighlight } from '../hooks/useFocusHighlight';
import { usePersistentState } from '../hooks/usePersistentState';
import { pluralise } from '../lib/bulkUpdate';
import { addLocalDays, getLocalDateString } from '../lib/dateUtils';
import { askAI } from '../lib/ai';
import { FEATURES, isExtraAIEnabled } from '../lib/features';
import { formatAIText } from '../lib/formatAIText';
import type { TrackingType, Habit } from '../types';

const HABIT_BULK_FIELDS: BulkEditField[] = [
  {
    key: 'category',
    label: 'Category',
    kind: 'choice',
    options: [
      { label: 'Health', value: 'Health' },
      { label: 'Mindfulness', value: 'Mindfulness' },
      { label: 'Learning', value: 'Learning' },
      { label: 'Productivity', value: 'Productivity' },
      { label: 'Financial', value: 'Financial' },
    ],
  },
  { key: 'reminderTime', label: 'Reminder', kind: 'time' },
];

interface HabitWithLogs extends Habit {
  logs: { date: string; value: number }[];
}

export function Habits() {
  const { 
    habits, 
    createHabit, 
    updateHabit,
    updateHabits,
    revertHabits,
    deleteHabit, 
    deleteHabits,
    restoreHabits,
    logHabit, 
    getTodaysLog,
  } = useHabitContext();
  const { getGoalById, addXPToGoal } = useGoalContext();
  const { recordHabitCompletion } = useGamification();
  const { pushUndo } = useUndo();
  const { 
    getTodaysLog: getTodaysDailyLog, 
    createOrUpdateLog,
    hasCheckedInToday,
    getRecentLogs,
  } = useDailyLogContext();

  const [isHabitFormOpen, setIsHabitFormOpen] = useState(false);
  const [editingHabit, setEditingHabit] = useState<HabitWithLogs | null>(null);
  const [isCheckInOpen, setIsCheckInOpen] = useState(false);
  const [activityFilter, setActivityFilter] = usePersistentState<string>('assisy_habits_activity', '');

  const [aiInsights, setAiInsights] = useState<string | null>(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] = useState<string | null>(null);
  const { refresh } = useDataVersion();
  const onRefresh = useCallback(async () => { refresh(); }, [refresh]);
  const { pullDistance, isRefreshing: pullRefreshing, containerRef } = usePullToRefresh({ onRefresh });

  const todaysDailyLog = getTodaysDailyLog();
  const checkedInToday = hasCheckedInToday();
  const recentLogs = getRecentLogs(7);
  const recentLogs30 = getRecentLogs(30);

  // Every habit is always listed, so search only has to clear the graph filter.
  const handleSearchFocus = useCallback(() => setActivityFilter(''), [setActivityFilter]);
  useFocusHighlight(handleSearchFocus);

  const isHabitCompleted = useCallback((h: HabitWithLogs) => {
    const val = getTodaysLog(h.id);
    return h.dailyTarget ? val >= h.dailyTarget : val > 0;
  }, [getTodaysLog]);

  const visibleHabitIds = useMemo(() => habits.map(h => h.id), [habits]);
  const selection = useBulkSelection(visibleHabitIds);

  const selectionProps = (habitId: string) => ({
    selectionMode: selection.active,
    isSelected: selection.isSelected(habitId),
    onSelectToggle: selection.toggle,
  });

  const handleBulkDelete = () => {
    const ids = Array.from(selection.selectedIds);
    if (ids.length === 0) return;
    const removed = deleteHabits(ids);
    selection.clear();
    pushUndo(
      `${pluralise(removed.length, 'habit')} deleted`,
      () => restoreHabits(removed),
    );
  };

  const handleBulkEdit = (key: string, value: string | number | null) => {
    const ids = Array.from(selection.selectedIds);
    if (ids.length === 0) return;

    // Clearing the reminder time has to remove the field, not store an empty
    // string, or the reminder scheduler would try to parse "".
    const updates: Partial<Habit> =
      key === 'reminderTime'
        ? { reminderTime: value === null ? undefined : String(value) }
        : ({ [key]: value } as Partial<Habit>);

    const patches = updateHabits(ids, updates);
    if (patches.length === 0) return;
    // Selection stays so several fields can be applied in a row.
    pushUndo(
      `${pluralise(patches.length, 'habit')} updated`,
      () => revertHabits(patches),
    );
  };

  const totalHabits = habits.length;
  const todayCompletedCount = habits.filter(isHabitCompleted).length;

  const filteredHabitsForGraph = useMemo(() => {
    if (!activityFilter) return habits;
    if (activityFilter.startsWith('goal:')) {
      const goalId = activityFilter.slice(5);
      return habits.filter(h => h.goalId === goalId);
    }
    return habits.filter(h => h.id === activityFilter);
  }, [habits, activityFilter]);

  const allHabitLogs = useMemo(() => {
    const source = filteredHabitsForGraph;
    if (source.length === 1) return source[0].logs;
    const logMap = new Map<string, number>();
    source.forEach(habit => {
      habit.logs.forEach(log => {
        const existing = logMap.get(log.date) || 0;
        logMap.set(log.date, existing + (log.value > 0 ? 1 : 0));
      });
    });
    return Array.from(logMap.entries()).map(([date, value]) => ({ date, value }));
  }, [filteredHabitsForGraph]);

  const goalGroupsForFilter = useMemo(() => {
    const groups = new Map<string, { title: string; count: number }>();
    for (const h of habits) {
      if (h.goalId) {
        const goal = getGoalById(h.goalId);
        if (goal && !groups.has(h.goalId)) {
          groups.set(h.goalId, { title: goal.title, count: 0 });
        }
        if (groups.has(h.goalId)) {
          groups.get(h.goalId)!.count++;
        }
      }
    }
    return [...groups.entries()];
  }, [habits, getGoalById]);

  const moodScores = useMemo(() => {
    return recentLogs30
      .filter(log => typeof log.sentimentScore === 'number')
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      .map(log => ({ date: new Date(log.date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), score: log.sentimentScore! }));
  }, [recentLogs30]);

  const handleGenerateInsights = async () => {
    setInsightsLoading(true);
    setInsightsError(null);
    try {
      const habitData = habits.map(h => {
        const last30 = h.logs
          .filter(l => {
            const logDate = new Date(l.date);
            const cutoff = new Date();
            cutoff.setDate(cutoff.getDate() - 30);
            return logDate >= cutoff;
          });
        const completedDays = last30.filter(l => l.value > 0).length;
        return `${h.name} (${h.trackingType}): ${completedDays}/30 days completed`;
      }).join('; ');

      const prompt = `You are a habit coach. Analyze these habit tracking patterns and provide 3-4 specific insights about consistency, suggestions for improvement, and habit stacking opportunities. Habits: ${habitData}`;
      const result = await askAI(prompt);
      setAiInsights(result);
    } catch {
      setInsightsError('Failed to generate insights. Please try again.');
    } finally {
      setInsightsLoading(false);
    }
  };

  const handleCreateHabit = (data: {
    name: string;
    trackingType: TrackingType;
    category: string;
    xpPerUnit: number;
    dailyTarget?: number;
    reminderTime?: string;
    goalId?: string;
  }) => {
    createHabit(data.name, data.trackingType, data.category, data.xpPerUnit, data.dailyTarget, data.reminderTime, data.goalId);
    setIsHabitFormOpen(false);
  };

  const handleUpdateHabit = (data: {
    name: string;
    trackingType: TrackingType;
    category: string;
    xpPerUnit: number;
    dailyTarget?: number;
    reminderTime?: string;
    goalId?: string;
  }) => {
    if (!editingHabit) return;
    updateHabit(editingHabit.id, {
      name: data.name,
      trackingType: data.trackingType,
      category: data.category,
      xpPerUnit: data.xpPerUnit,
      dailyTarget: data.dailyTarget,
      reminderTime: data.reminderTime,
      goalId: data.goalId,
    });
    setEditingHabit(null);
    setIsHabitFormOpen(false);
  };

  const handleLogWithXP = useCallback((habitId: string, value: number) => {
    const habit = habits.find(h => h.id === habitId);
    if (!habit) return;

    const oldValue = getTodaysLog(habitId);
    logHabit(habitId, value);

    if (value > oldValue) {
      const xpDelta = (value - oldValue) * habit.xpPerUnit;
      if (xpDelta > 0) {
        if (habit.goalId) addXPToGoal(habit.goalId, xpDelta);
        recordHabitCompletion(habit.category, xpDelta);
      }
    }
  }, [habits, getTodaysLog, logHabit, addXPToGoal, recordHabitCompletion]);

  const handleEdit = (habit: HabitWithLogs) => {
    setEditingHabit(habit);
    setIsHabitFormOpen(true);
  };

  const handleCloseForm = () => {
    setEditingHabit(null);
    setIsHabitFormOpen(false);
  };

  const handleCheckIn = (data: Parameters<typeof createOrUpdateLog>[1]) => {
    createOrUpdateLog(new Date(), data);
    setIsCheckInOpen(false);
  };

  const showHabitCoach = isExtraAIEnabled() && habits.length > 0;

  const habitsLeft = totalHabits - todayCompletedCount;

  // Share of habit-days met recently, and full days in a row. Today only counts
  // towards the run once it is finished, so an open day does not reset it.
  const record = useMemo(() => {
    const dayMet = (back: number) => {
      const date = getLocalDateString(addLocalDays(new Date(), -back));
      return habits.filter(h => (h.logs.find(l => l.date === date)?.value ?? 0) >= (h.dailyTarget || 1)).length;
    };
    const rate = (days: number) => {
      let done = 0;
      for (let back = 0; back < days; back += 1) done += dayMet(back);
      return habits.length > 0 ? Math.round((done / (days * habits.length)) * 100) : 0;
    };
    let fullDays = 0;
    for (let back = 0; habits.length > 0 && back < 365; back += 1) {
      if (dayMet(back) === habits.length) fullDays += 1;
      else if (back > 0) break;
    }
    return { week: rate(7), month: rate(30), fullDays };
  }, [habits]);

  return (
    <div ref={containerRef} className="space-y-6">
      <PullToRefreshIndicator pullDistance={pullDistance} isRefreshing={pullRefreshing} />

      <h2 className="sr-only">Habits</h2>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          icon={BookOpen}
          onClick={() => setIsCheckInOpen(true)}
          className={checkedInToday ? '!text-[var(--action)]' : ''}
        >
          {checkedInToday ? 'Update check-in' : 'Daily check-in'}
        </Button>
        {(habits.length > 3 || selection.active) && (
          <SelectButton
            active={selection.active}
            onClick={() => selection.active ? selection.clear() : selection.start()}
          />
        )}
        <Button variant="primary" icon={Plus} className="plan-create" onClick={() => setIsHabitFormOpen(true)}>New habit</Button>
      </div>

      {habits.length === 0 ? (
        <div className="panel flex flex-col items-start gap-6 p-6 sm:flex-row sm:items-center sm:p-8">
          <Ring value={0.25} size={100} stroke={13} className="w-24 shrink-0 md:w-36" />
          <div>
            <h3 className="text-2xl">Start with one small thing</h3>
            <p className="mt-2 max-w-prose text-[var(--ink-muted)]">
              Pick a habit you can do every day. Tick it off and watch the streak build.
            </p>
            <Button variant="primary" icon={Plus} className="mt-6" onClick={() => setIsHabitFormOpen(true)}>Create your first habit</Button>
          </div>
        </div>
      ) : (
        <div className="grid items-start gap-3 md:gap-6 lg:grid-cols-[19rem_minmax(0,1fr)]">
          <section aria-label="Habit performance" className="panel p-6 md:p-8">
            <div className="flex items-center gap-6 lg:flex-col lg:gap-6">
              <div className="relative w-24 shrink-0 lg:w-52">
                <Ring value={todayCompletedCount / totalHabits} size={100} stroke={13} className="w-full" />
                <p className="absolute inset-0 grid place-content-center text-center">
                  <span className="big-number text-3xl lg:text-7xl">{todayCompletedCount}</span>
                  <span className="mt-1 text-xs font-semibold text-[var(--ink-muted)] lg:text-base">of {totalHabits}</span>
                </p>
              </div>
              <p className="text-xl font-bold leading-tight lg:text-center">
                {habitsLeft === 0 ? 'All done today. Nice.' : `${habitsLeft} ${habitsLeft === 1 ? 'habit' : 'habits'} left today`}
              </p>
            </div>
            <dl className="mt-4 flex justify-between gap-4 border-t border-[var(--rule)] pt-4 font-semibold tabular-nums lg:mt-6 lg:block lg:space-y-2 lg:pt-6">
              {[
                ['Full days in a row', record.fullDays],
                ['Last 7 days', `${record.week}%`],
                ['Last 30 days', `${record.month}%`],
              ].map(([label, value]) => (
                <div key={label} className="flex flex-col-reverse lg:flex-row lg:justify-between lg:gap-4">
                  <dt className="text-sm text-[var(--ink-muted)] lg:text-base">{label}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
          </section>

          <ul className="panel px-6 py-2 md:px-8 md:py-3">
            {habits.map(habit => (
              <HabitCard
                key={habit.id}
                habit={habit}
                todaysValue={getTodaysLog(habit.id)}
                goalName={habit.goalId ? getGoalById(habit.goalId)?.title : undefined}
                onLog={handleLogWithXP}
                onDelete={deleteHabit}
                onEdit={handleEdit}
                {...selectionProps(habit.id)}
              />
            ))}
          </ul>
        </div>
      )}

      {/* Activity and consistency */}
      {habits.length > 0 && (
        <section aria-label="Habit history" className="grid gap-4 lg:grid-cols-[minmax(22rem,0.9fr)_minmax(0,1.1fr)]">
          <div className="panel p-6 md:p-8">
            <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="section-title">Activity record</h2>
                <p className="mt-1 text-sm text-[var(--ink-muted)]">The last 18 weeks.</p>
              </div>
              <select
                aria-label="Filter activity record"
                value={activityFilter}
                onChange={(e) => setActivityFilter(e.target.value)}
                className="ui-field-control max-w-44 px-3 text-sm"
              >
                <option value="">All Habits</option>
                {goalGroupsForFilter.length > 0 && (
                  <optgroup label="By Goal">
                    {goalGroupsForFilter.map(([goalId, { title, count }]) => (
                      <option key={goalId} value={`goal:${goalId}`}>{title} ({count})</option>
                    ))}
                  </optgroup>
                )}
                <optgroup label="Individual Habits">
                  {habits.map(h => (
                    <option key={h.id} value={h.id}>{h.name}</option>
                  ))}
                </optgroup>
              </select>
            </div>
            <ContributionGraph
              logs={allHabitLogs}
              weeks={18}
              maxValue={filteredHabitsForGraph.length === 1 ? undefined : filteredHabitsForGraph.length}
            />
          </div>

          <div className="panel p-6 md:p-8">
            <div className="mb-4">
              <h2 className="section-title">30-day consistency</h2>
              <p className="mt-1 text-sm text-[var(--ink-muted)]">Days each habit met its daily target.</p>
            </div>
            <div className="divide-y divide-[var(--rule)]">
              {[...habits]
                .map(h => {
                  const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - 30);
                  const last30 = h.logs.filter(l => new Date(l.date) >= cutoff);
                  const threshold = h.dailyTarget || 1;
                  const completedDays = last30.filter(l => l.value >= threshold).length;
                  return { h, pct: Math.round((completedDays / 30) * 100), completedDays };
                })
                .sort((a, b) => b.pct - a.pct)
                .map(({ h, pct, completedDays }) => (
                  <div key={h.id} className="grid min-h-12 grid-cols-[minmax(7rem,10rem)_1fr_auto] items-center gap-3 py-2">
                    <span className="truncate text-sm font-medium text-[var(--ink-secondary)]">{h.name}</span>
                    <div className="meter"><span style={{ width: `${pct}%` }} /></div>
                    <span className={`w-12 flex-shrink-0 text-right text-sm font-semibold tabular-nums text-[var(--ink-muted)]`}>{completedDays}/30</span>
                  </div>
                ))}
            </div>
          </div>
        </section>
      )}

      {(showHabitCoach || FEATURES.bodyMetrics) && <section aria-label="Habit coaching and metrics" className={`grid gap-4 ${showHabitCoach && FEATURES.bodyMetrics ? 'lg:grid-cols-2' : ''}`}>
        {/* AI Habit Insights */}
        {showHabitCoach && (
          <div className="panel p-6 md:p-8">
            <div className={`flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center ${aiInsights || insightsError || insightsLoading ? 'mb-4' : ''}`}>
              <div>
                <h2 className="flex items-center gap-2 text-lg font-bold text-[var(--ink)]">
                  <Sparkles size={18} className="text-[var(--action)]" />
                  Habit coach
                </h2>
                <p className="mt-1 text-sm text-[var(--ink-muted)]">Pattern-based suggestions from your recent logs.</p>
              </div>
              <Button
                variant="secondary"
                size="sm"
                onClick={handleGenerateInsights}
                disabled={insightsLoading}
              >
                {insightsLoading ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                {insightsLoading ? 'Analyzing...' : 'Generate insights'}
              </Button>
            </div>
            {insightsError && (
              <div className="flex items-center gap-2 rounded-sm bg-[var(--danger-soft)] p-3 text-sm text-[var(--danger)]">
                <AlertTriangle size={14} />
                {insightsError}
              </div>
            )}
            {aiInsights && (
              <div
                className="space-y-1 text-sm leading-relaxed text-[var(--ink-secondary)]"
                dangerouslySetInnerHTML={{ __html: formatAIText(aiInsights) }}
              />
            )}
          </div>
        )}

        {FEATURES.bodyMetrics && <BodyMetrics />}
      </section>}

      {/* Mood Trend Sparkline */}
      {FEATURES.extraAI && moodScores.length >= 2 && (
        <div className="panel p-4 sm:p-6">
          <h2 className={`font-semibold mb-4 text-[var(--ink)]`}>
            Mood Trend
          </h2>
          <div className="overflow-x-auto">
            <svg viewBox={`0 0 ${Math.max(moodScores.length * 40, 200)} 80`} className="w-full h-20" preserveAspectRatio="none">
              <polyline
                fill="none"
                stroke="var(--action)"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                points={moodScores.map((s, i) => `${i * 40 + 20},${80 - (s.score / 10) * 70}`).join(' ')}
              />
              {moodScores.map((s, i) => (
                <g key={i}>
                  <circle
                    cx={i * 40 + 20}
                    cy={80 - (s.score / 10) * 70}
                    r="3"
                    fill="var(--action)"
                  />
                  <title>{s.date}: {s.score}/10</title>
                </g>
              ))}
            </svg>
          </div>
          <div className="flex justify-between mt-1">
            <span className={`text-xs text-[var(--ink-muted)]`}>{moodScores[0]?.date}</span>
            <span className={`text-xs text-[var(--ink-muted)]`}>{moodScores[moodScores.length - 1]?.date}</span>
          </div>
        </div>
      )}

      {/* Recent Check-ins Summary */}
      {recentLogs.length > 0 && (
        <div className="panel p-4 sm:p-6">
          <h2 className={`font-semibold mb-4 text-[var(--ink)]`}>
            Recent Check-ins
          </h2>
          <div className="space-y-3">
            {recentLogs.slice(0, 5).map((log) => {
              const htmlToLines = (html: string): string[] => {
                const el = document.createElement('div');
                el.innerHTML = html;
                const items = Array.from(el.querySelectorAll('li'));
                if (items.length > 0) return items.map(li => li.textContent?.trim() || '').filter(Boolean);
                return (el.textContent || '').split('\n').map(s => s.trim()).filter(Boolean);
              };
              return (
                <div 
                  key={log.id}
                  className={`p-3 rounded-md bg-[var(--surface)]`}
                >
                  <div className="flex items-center justify-between mb-2">
                    <span className={`text-sm font-medium text-[var(--ink)]`}>
                      {new Date(log.date).toLocaleDateString('en-US', { 
                        weekday: 'short', 
                        month: 'short', 
                        day: 'numeric' 
                      })}
                    </span>
                    {log.energyLevel && (
                      <span className={`text-xs px-2 py-1 rounded-full flex items-center gap-1 ${
                        log.energyLevel <= 3 
                          ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                          : log.energyLevel <= 6
                          ? 'bg-[var(--warning-soft)] text-[var(--warning)]'
                          : 'bg-[var(--success-soft)] text-[var(--success)]'
                      }`}>
                        <Zap size={10} />{log.energyLevel}/10
                      </span>
                    )}
                  </div>
                  {log.wins && (
                    <div className={`text-xs text-[var(--ink-secondary)]`}>
                      {htmlToLines(log.wins).slice(0, 3).map((line, i) => (
                        <p key={i}><span className="text-[var(--success)]">•</span> {line}</p>
                      ))}
                    </div>
                  )}
                  {log.tomorrowFocus && (
                    <div className={`text-xs mt-1 text-[var(--ink-muted)]`}>
                      {htmlToLines(log.tomorrowFocus).slice(0, 1).map((line, i) => (
                        <p key={i}><span className="text-[var(--action)]">→</span> {line}</p>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modals */}
      <HabitForm
        isOpen={isHabitFormOpen}
        onSubmit={editingHabit ? handleUpdateHabit : handleCreateHabit}
        onCancel={handleCloseForm}
        editingHabit={editingHabit}
      />

      <DailyCheckIn
        isOpen={isCheckInOpen}
        existingLog={todaysDailyLog}
        onSubmit={handleCheckIn}
        onCancel={() => setIsCheckInOpen(false)}
      />

      <BulkActionBar
        count={selection.count}
        itemLabel="habit"
        allSelected={selection.allSelected}
        onSelectAll={selection.selectAll}
        onDelete={handleBulkDelete}
        onClear={selection.clear}
      >
        <BulkEditMenu fields={HABIT_BULK_FIELDS} onApply={handleBulkEdit} />
      </BulkActionBar>
    </div>
  );
}
