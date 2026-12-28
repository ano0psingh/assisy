import { useState, useMemo, useCallback } from 'react';
import { Plus, ListFilter, LayoutGrid, List, Pencil, CheckCircle, Archive, RotateCcw, Trash2 } from 'lucide-react';
import { useGoalContext } from '../context/GoalContext';
import { useTaskContext } from '../context/TaskContext';
import { useHabitContext } from '../context/HabitContext';
import { useGamification } from '../context/GamificationContext';
import { useDataVersion } from '../context/DataVersionContext';
import { usePullToRefresh } from '../hooks/usePullToRefresh';
import { PullToRefreshIndicator } from '../components/common/PullToRefreshIndicator';
import { GoalCard } from '../components/goals/GoalCard';
import { GoalForm } from '../components/goals/GoalForm';
import { GoalDetail } from '../components/goals/GoalDetail';
import { LevelRing } from '../components/goals/LevelRing';
import { useUndo } from '../components/common/UndoToast';
import { useBulkSelection } from '../hooks/useBulkSelection';
import { BulkActionBar } from '../components/common/BulkActionBar';
import { BulkEditMenu, type BulkEditField } from '../components/common/BulkEditMenu';
import { useFocusHighlight } from '../hooks/useFocusHighlight';
import { usePersistentSet, usePersistentState } from '../hooks/usePersistentState';
import { pluralise } from '../lib/bulkUpdate';

const GOAL_BULK_FIELDS: BulkEditField[] = [
  {
    key: 'category',
    label: 'Category',
    kind: 'choice',
    options: [
      { label: 'Personal', value: 'Personal' },
      { label: 'Financial', value: 'Financial' },
      { label: 'Professional', value: 'Professional' },
    ],
  },
];
import { SelectButton, SelectionCheckbox, SelectionIndicator } from '../components/common/SelectionControls';
import type { Goal, TaskCategory, GoalStatus } from '../types';
import { Button, IconButton } from '../components/ui';
import { InlineGoalName } from '../components/goals/InlineGoalName';
import { formatGoalTargetDate, getLevelShare, isGoalOverdue } from '../lib/goalUtils';

type FilterStatus = 'all' | 'Active' | 'Completed' | 'Archived';

export function Goals() {
  const { 
    goals, 
    createGoal, 
    updateGoal,
    updateGoals,
    revertGoals,
    deleteGoals,
    restoreGoals,
    completeGoal, 
    reactivateGoal,
    linkTaskToGoal,
    unlinkTaskFromGoal,
    calculateGoalProgress,
    getSubGoals,
    addXPToGoal,
  } = useGoalContext();
  const { tasks, completeTask, uncompleteTask, updateTask, updateTasks, revertTasks } = useTaskContext();
  const { habits, updateHabits, revertHabits } = useHabitContext();
  const { recordGoalCompletion, recordTaskCompletion, updateStreak, checkAndUnlockAchievements } = useGamification();
  const { pushUndo } = useUndo();
  
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const [selectedGoalId, setSelectedGoalId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = usePersistentState<FilterStatus>('assisy_goals_status', 'all');
  const [categoryFilter, setCategoryFilter] = usePersistentState<TaskCategory | 'all'>('assisy_goals_category', 'all');
  const [expandedGoals, setExpandedGoals] = usePersistentSet('assisy_goals_expanded');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [viewMode, setViewMode] = usePersistentState<'garden' | 'list'>('assisy_goals_view', 'garden');
  const { refresh } = useDataVersion();
  const onRefresh = useCallback(async () => { refresh(); }, [refresh]);
  const { pullDistance, isRefreshing: pullRefreshing, containerRef } = usePullToRefresh({ onRefresh });

  // Arriving from global search: show the list view and drop filters, so the
  // goal we are scrolling to is actually on screen.
  const handleSearchFocus = useCallback(() => {
    setStatusFilter('all');
    setCategoryFilter('all');
    setViewMode('list');
    setSelectedGoalId(null);
  }, [setStatusFilter, setCategoryFilter, setViewMode]);
  useFocusHighlight(handleSearchFocus);

  // Always get fresh goal data from goals array (fixes stale state issues)
  const selectedGoal = selectedGoalId ? goals.find(g => g.id === selectedGoalId) || null : null;

  // Get completed task IDs for progress calculation
  const completedTaskIds = tasks
    .filter(t => t.status === 'Completed')
    .map(t => t.id);

  // Clean up stale linkedTaskIds (references to tasks that no longer exist)
  const taskIdSet = useMemo(() => new Set(tasks.map(t => t.id)), [tasks]);
  useMemo(() => {
    goals.forEach(goal => {
      const valid = goal.linkedTaskIds.filter(id => taskIdSet.has(id));
      if (valid.length !== goal.linkedTaskIds.length) {
        updateGoal(goal.id, { linkedTaskIds: valid });
      }
    });
  // Run only when task set changes
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskIdSet]);

  // Filter and sort goals - only show top-level goals in main list
  const filteredGoals = useMemo(() => {
    return goals
      .filter(goal => {
        // Only show top-level goals (no parent)
        if (goal.parentGoalId) return false;
        if (statusFilter !== 'all' && goal.status !== statusFilter) return false;
        if (categoryFilter !== 'all' && goal.category !== categoryFilter) return false;
        return true;
      })
      .sort((a, b) => {
        // Active first, then by creation date
        const statusOrder: Record<GoalStatus, number> = { Active: 0, Completed: 1, Archived: 2 };
        if (statusOrder[a.status] !== statusOrder[b.status]) {
          return statusOrder[a.status] - statusOrder[b.status];
        }
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
  }, [goals, statusFilter, categoryFilter]);

  // Sub-goals are only on screen in list view under an expanded parent, but
  // they are selectable there, so they have to count as visible.
  const visibleGoalIds = useMemo(() => {
    const ids = filteredGoals.map(g => g.id);
    if (viewMode === 'list') {
      filteredGoals.forEach(g => {
        if (expandedGoals.has(g.id)) getSubGoals(g.id).forEach(sg => ids.push(sg.id));
      });
    }
    return ids;
  }, [filteredGoals, viewMode, expandedGoals, getSubGoals]);
  const selection = useBulkSelection(visibleGoalIds);

  const selectionProps = (goalId: string) => ({
    selectionMode: selection.active,
    isSelected: selection.isSelected(goalId),
    onSelectToggle: selection.toggle,
  });

  const handleBulkDelete = () => {
    const ids = Array.from(selection.selectedIds);
    if (ids.length === 0) return;
    const removed = deleteGoals(ids);
    if (removed.length === 0) return;
    selection.clear();

    // Tasks and habits keep a goalId, so unlink them rather than leaving
    // references to goals that no longer exist. The tasks themselves survive.
    const goneIds = new Set(removed.map(g => g.id));
    const orphanedTaskIds = tasks.filter(t => t.goalId && goneIds.has(t.goalId)).map(t => t.id);
    const orphanedHabitIds = habits.filter(h => h.goalId && goneIds.has(h.goalId)).map(h => h.id);
    const taskPatches = updateTasks(orphanedTaskIds, { goalId: undefined });
    const habitPatches = updateHabits(orphanedHabitIds, { goalId: undefined });

    // `removed` can exceed the selection, since deleting a goal takes its
    // sub-goals with it — report what actually went.
    const extra = removed.length - ids.length;
    const label = extra > 0
      ? `${pluralise(ids.length, 'goal')} + ${pluralise(extra, 'sub-goal')} deleted`
      : `${pluralise(removed.length, 'goal')} deleted`;
    pushUndo(label, () => {
      restoreGoals(removed);
      revertTasks(taskPatches);
      revertHabits(habitPatches);
    });
  };

  const handleBulkEdit = (key: string, value: string | number | null) => {
    const ids = Array.from(selection.selectedIds);
    if (ids.length === 0) return;
    const patches = updateGoals(ids, { [key]: value } as Partial<Goal>);
    if (patches.length === 0) return;
    // Selection stays so several fields can be applied in a row.
    pushUndo(
      `${pluralise(patches.length, 'goal')} updated`,
      () => revertGoals(patches),
    );
  };

  const toggleGoalExpanded = (goalId: string) => {
    setExpandedGoals(prev => {
      const next = new Set(prev);
      if (next.has(goalId)) {
        next.delete(goalId);
      } else {
        next.add(goalId);
      }
      return next;
    });
  };

  const handleCreateGoal = (data: { title: string; description: string; category: TaskCategory; parentGoalId?: string; targetDate?: string; priority: Goal['priority']; nextAction?: string }) => {
    createGoal(data.title, data.description, data.category, data.parentGoalId, undefined, {
      targetDate: data.targetDate,
      priority: data.priority,
      nextAction: data.nextAction,
    });
    setIsFormOpen(false);
  };

  const handleUpdateGoal = (data: { title: string; description: string; category: TaskCategory; parentGoalId?: string; targetDate?: string; priority: Goal['priority']; nextAction?: string }) => {
    if (!editingGoal) return;
    updateGoal(editingGoal.id, {
      title: data.title,
      description: data.description,
      category: data.category,
      parentGoalId: data.parentGoalId,
      targetDate: data.targetDate,
      priority: data.priority,
      nextAction: data.nextAction,
    });
    setEditingGoal(null);
    setIsFormOpen(false);
  };

  const handleEdit = (goal: Goal) => {
    setEditingGoal(goal);
    setIsFormOpen(true);
  };

  const handleCloseForm = () => {
    setEditingGoal(null);
    setIsFormOpen(false);
  };

  const getLinkedTasks = (goal: Goal) => {
    return tasks.filter(task => goal.linkedTaskIds.includes(task.id));
  };

  const getCompletedTasksCount = (goal: Goal) => {
    return tasks.filter(task => 
      goal.linkedTaskIds.includes(task.id) && task.status === 'Completed'
    ).length;
  };

  // Calculate progress on-the-fly for display
  const getGoalProgress = (goal: Goal) => {
    if (goal.status === 'Completed') return 100;
    return calculateGoalProgress(goal, completedTaskIds, goals, tasks);
  };

  const handleArchiveGoal = (goalId: string) => {
    const patches = updateGoals([goalId], { status: 'Archived' });
    if (patches.length > 0) pushUndo('Goal archived', () => revertGoals(patches));
  };

  // Delete goals, retaining linked tasks and their goal references for undo.
  const handleDeleteGoal = (goalId: string) => {
    const removed = deleteGoals([goalId]);
    if (removed.length === 0) return;
    const removedIds = new Set(removed.map(goal => goal.id));
    const taskPatches = updateTasks(tasks.filter(task => task.goalId && removedIds.has(task.goalId)).map(task => task.id), { goalId: undefined });
    const habitPatches = updateHabits(habits.filter(habit => habit.goalId && removedIds.has(habit.goalId)).map(habit => habit.id), { goalId: undefined });
    pushUndo(`${pluralise(removed.length, 'goal')} deleted`, () => {
      restoreGoals(removed);
      revertTasks(taskPatches);
      revertHabits(habitPatches);
    });
  };

  // Complete goal and all linked tasks (including sub-goals' tasks)
  const handleCompleteGoal = (goalId: string) => {
    const goalToComplete = goals.find(g => g.id === goalId);
    if (!goalToComplete) return;

    // Collect all goal IDs (this goal + sub-goals)
    const allGoalIds = new Set<string>([goalId]);
    const collectSubGoals = (parentId: string) => {
      goals.filter(g => g.parentGoalId === parentId).forEach(sg => {
        allGoalIds.add(sg.id);
        collectSubGoals(sg.id);
      });
    };
    collectSubGoals(goalId);

    // Complete all tasks linked to these goals
    tasks.forEach(task => {
      if (task.goalId && allGoalIds.has(task.goalId) && task.status !== 'Completed') {
        completeTask(task.id);
      }
    });

    // Complete all sub-goals first
    allGoalIds.forEach(gId => {
      if (gId !== goalId) {
        completeGoal(gId);
      }
    });

    // Complete the main goal
    completeGoal(goalId);
    
    // Record goal completion in gamification
    recordGoalCompletion();
    setTimeout(() => checkAndUnlockAchievements(), 100);
  };

  // Link task to goal - also updates task's goalId
  const handleLinkTask = (goalId: string, taskId: string) => {
    // Check if task is already linked to another goal
    const task = tasks.find(t => t.id === taskId);
    if (task?.goalId) {
      alert('This task is already linked to another goal. Unlink it first.');
      return;
    }
    
    // Update goal's linkedTaskIds
    linkTaskToGoal(goalId, taskId);
    // Update task's goalId
    updateTask(taskId, { goalId });
  };

  // Unlink task from goal - also clears task's goalId
  const handleUnlinkTask = (goalId: string, taskId: string) => {
    // Update goal's linkedTaskIds
    unlinkTaskFromGoal(goalId, taskId);
    // Clear task's goalId
    updateTask(taskId, { goalId: undefined });
  };

  const filtersActive = statusFilter !== 'all' || categoryFilter !== 'all';

  const getMilestoneStats = (goal: Goal) => {
    const ms = goal.milestones || [];
    return { completed: ms.filter(m => m.isCompleted).length, total: ms.length };
  };

  return (
    <div ref={containerRef} className="space-y-6">
      <PullToRefreshIndicator pullDistance={pullDistance} isRefreshing={pullRefreshing} />
      <h2 className="sr-only">Goals</h2>
      <Button variant="primary" icon={Plus} className="plan-create" onClick={() => setIsFormOpen(true)}>New goal</Button>
      {/* A handful of goals needs no tools. */}
      {(goals.length > 3 || filtersActive || viewMode === 'list' || selection.active) && <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setFiltersOpen(!filtersOpen)}
          aria-expanded={filtersOpen}
          className={`ui-control ui-button ui-button--secondary flex items-center gap-2 px-4 ${filtersActive ? '!text-[var(--action)]' : ''}`}
        >
          <ListFilter size={16} aria-hidden="true" /> <span className="sr-only sm:not-sr-only">Filters</span>
        </button>
        <div className="segmented" role="group" aria-label="Goal layout">
          {([['garden', 'Cards', LayoutGrid], ['list', 'List', List]] as const).map(([mode, label, Icon]) => (
            <button
              key={mode}
              type="button"
              onClick={() => setViewMode(mode)}
              aria-pressed={viewMode === mode}
              aria-label={label}
              title={label}
              className={`flex items-center px-4 ${viewMode === mode ? 'bg-[var(--surface-inset)] text-[var(--ink)]' : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'}`}
            >
              <Icon size={17} aria-hidden="true" />
            </button>
          ))}
        </div>
        <SelectButton
          active={selection.active}
          onClick={() => selection.active ? selection.clear() : selection.start()}
          disabled={filteredGoals.length === 0}
        />
        {filtersActive && (
          <p className="flex w-full items-center gap-3 text-sm text-[var(--ink-muted)]">
            Showing {filteredGoals.length} of {goals.length}
            <button type="button" onClick={() => { setStatusFilter('all'); setCategoryFilter('all'); }} className="font-semibold text-[var(--action)] hover:underline">
              Clear filters
            </button>
          </p>
        )}
      </div>}
      {filtersOpen && (
        <div className="flex flex-wrap items-center gap-3 panel p-4">
          <div className="flex items-center gap-2">
            <label className="text-xs text-[var(--ink-muted)]">Status</label>
            <div className="segmented">
              {(['all', 'Active', 'Completed', 'Archived'] as const).map((status) => (
                <button key={status} onClick={() => setStatusFilter(status)} className={`px-3 py-1 text-xs font-medium capitalize transition-colors ${statusFilter === status ? 'bg-[var(--action-soft)] text-[var(--action)]' : 'text-[var(--ink-muted)] hover:bg-[var(--state-hover)]'}`}>
                  {status}
                </button>
              ))}
            </div>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-xs text-[var(--ink-muted)]">Category</label>
            <div className="segmented">
              {(['all', 'Personal', 'Financial', 'Professional'] as const).map((cat) => (
                <button key={cat} onClick={() => setCategoryFilter(cat)} className={`px-3 py-1 text-xs font-medium transition-colors ${categoryFilter === cat ? 'bg-[var(--action-soft)] text-[var(--action)]' : 'text-[var(--ink-muted)] hover:bg-[var(--state-hover)]'}`}>
                  {cat === 'all' ? 'All' : cat}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Goals */}
      {filteredGoals.length === 0 ? (
        <div className="panel flex flex-col items-start gap-6 p-6 sm:flex-row sm:items-center sm:p-8">
          <LevelRing level={goals.length === 0 ? 1 : 0} value={goals.length === 0 ? 0.25 : 0} />
          <div>
            <h3 className="text-2xl">{goals.length === 0 ? 'What do you want to get good at?' : 'No goals match these filters'}</h3>
            <p className="mt-2 max-w-prose text-[var(--ink-muted)]">
              {goals.length === 0
                ? 'Set a goal, link tasks to it, and it levels up every time you finish one.'
                : 'Clear the filters to see all your goals.'}
            </p>
            {goals.length === 0 && (
              <Button variant="primary" icon={Plus} className="mt-6" onClick={() => setIsFormOpen(true)}>Create your first goal</Button>
            )}
          </div>
        </div>
      ) : viewMode === 'garden' ? (
        <div className="grid gap-3 md:grid-cols-2 md:gap-6 xl:grid-cols-3">
          {filteredGoals.map((goal) => {
            const ms = getMilestoneStats(goal);
            const isSelected = selection.isSelected(goal.id);
            const overdue = isGoalOverdue(goal);
            const health = goal.healthCheckIns.at(-1)?.status;

            return (
              <div
                key={goal.id}
                data-focus-id={goal.id}
                onClick={() => selection.active ? selection.toggle(goal.id) : setSelectedGoalId(goal.id)}
                role={selection.active ? 'checkbox' : undefined}
                aria-checked={selection.active ? isSelected : undefined}
                className={`panel card-hover relative flex cursor-pointer items-center gap-6 p-6 text-left transition-[background-color,transform] duration-200 md:flex-col md:items-start md:p-8 ${
                  isSelected ? 'outline outline-[3px] outline-[var(--action)]' : ''
                }`}
              >
                {selection.active && (
                  <span className="absolute right-4 top-4 z-10">
                    <SelectionIndicator selected={isSelected} />
                  </span>
                )}
                <LevelRing level={goal.level || 1} value={getLevelShare(goal)} />
                <div className="min-w-0 flex-1">
                  <h3 className="text-lg leading-snug md:text-[1.375rem]">
                    <InlineGoalName name={goal.title} onSave={title => updateGoal(goal.id, { title })} onOpen={() => selection.active ? selection.toggle(goal.id) : setSelectedGoalId(goal.id)} />
                  </h3>
                  {goal.nextAction && <p className="mt-1 line-clamp-2 text-[var(--ink-secondary)]">Next: {goal.nextAction}</p>}
                  <p className="mt-2 flex flex-wrap gap-x-3 text-sm tabular-nums text-[var(--ink-muted)]">
                    <span>{goal.status === 'Active' ? `${goal.currentLevelXP} of ${goal.xpToNextLevel} XP` : goal.status}</span>
                    {ms.total > 0 && <span>{ms.completed} of {ms.total} milestones</span>}
                    {goal.targetDate && (
                      <span role={overdue ? 'alert' : undefined} className={overdue ? 'font-semibold text-[var(--danger)]' : ''}>
                        {overdue ? 'Overdue ' : 'By '}{formatGoalTargetDate(goal.targetDate)}
                      </span>
                    )}
                    {health && health !== 'on-track' && <span className="capitalize">{health.replace('-', ' ')}</span>}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* ── List View ── */
        <div className="space-y-4">
          {filteredGoals.map((goal) => {
            const subGoals = getSubGoals(goal.id);
            const isExpanded = expandedGoals.has(goal.id);
            const hasChildren = subGoals.length > 0;
            const xpPct = goal.xpToNextLevel > 0
              ? Math.round((goal.currentLevelXP / goal.xpToNextLevel) * 100)
              : 100;
            
            return (
              <div key={goal.id} data-focus-id={goal.id}>
                {/* Augmented Goal Card wrapper */}
                <div
                  className={`panel group cursor-pointer p-6 transition-colors ${
                    selection.isSelected(goal.id)
                      ? 'outline outline-[3px] outline-[var(--action)]'
                      : 'hover:bg-[var(--state-hover)]'
                  }`}
                  onClick={() => selection.active ? selection.toggle(goal.id) : setSelectedGoalId(goal.id)}
                >
                  <div className="flex items-start gap-4">
                    {/* Level ring — replaced by a checkbox while selecting */}
                    <div className="flex-shrink-0">
                      {selection.active ? (
                        <SelectionCheckbox
                          selected={selection.isSelected(goal.id)}
                          onToggle={() => selection.toggle(goal.id)}
                          label={`Select "${goal.title}"`}
                          className="w-12 h-12 flex items-center justify-center"
                        />
                      ) : (
                        <LevelRing level={goal.level || 1} value={getLevelShare(goal)} size="sm" />
                      )}
                    </div>

                    <div className="flex-1 min-w-0">
                      {/* Title row */}
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className={`font-semibold text-lg ${
                          goal.status !== 'Active'
                            ? 'text-[var(--ink-muted)]'
                            : 'text-[var(--ink)]'
                        }`}>
                          <InlineGoalName name={goal.title} onSave={title => updateGoal(goal.id, { title })} onOpen={() => setSelectedGoalId(goal.id)} />
                        </h3>
                        {hasChildren && (
                          <button
                            onClick={(e) => { e.stopPropagation(); toggleGoalExpanded(goal.id); }}
                            className="flex items-center gap-1 rounded-sm border border-[var(--action)] bg-[var(--action-soft)] px-2 py-1 text-xs font-semibold text-[var(--action)]"
                          >
                            {subGoals.length} sub-goal{subGoals.length !== 1 ? 's' : ''}
                          </button>
                        )}
                      </div>

                      {goal.description && (
                        <p className={`text-sm mt-1 line-clamp-2 text-[var(--ink-muted)]`}>
                          {goal.description}
                        </p>
                      )}

                      {/* XP bar */}
                      <div className="mt-3">
                        <div className="flex items-center justify-between text-xs mb-1">
                          <span className={'text-[var(--ink-muted)]'}>
                            {goal.currentLevelXP}/{goal.xpToNextLevel} XP
                          </span>
                          <span className="font-medium text-[var(--ink)]">
                            {getGoalProgress(goal)}%
                          </span>
                        </div>
                        <div className="meter">
                          <span style={{ width: `${xpPct}%` }} />
                        </div>
                      </div>

                      {/* Tags */}
                      <div className="flex flex-wrap items-center gap-2 mt-3">
                        <span className={`badge ${
                          goal.category === 'Personal' ? 'badge-blue'
                            : goal.category === 'Financial' ? 'badge-green' : 'badge-gray'
                        }`}>
                          {goal.category}
                        </span>
                        <span className={`badge ${
                          goal.status === 'Completed' ? 'badge-green'
                            : goal.status === 'Archived' ? 'badge-gray' : 'badge-purple'
                        }`}>
                          {goal.status}
                        </span>
                        <span className={`text-xs text-[var(--ink-muted)]`}>
                          {getCompletedTasksCount(goal)}/{hasChildren ? subGoals.length : getLinkedTasks(goal).length} tasks
                        </span>
                        <span className="text-xs text-[var(--ink-muted)]">{goal.priority} priority</span>
                        {goal.targetDate && <span role={isGoalOverdue(goal) ? 'alert' : undefined} className={`text-xs ${isGoalOverdue(goal) ? 'font-semibold text-[var(--danger)]' : 'text-[var(--ink-muted)]'}`}>{isGoalOverdue(goal) ? 'Overdue ' : 'Target '}{formatGoalTargetDate(goal.targetDate)}</span>}
                        {goal.healthCheckIns.at(-1) && <span className="text-xs capitalize text-[var(--ink-muted)]">Health: {goal.healthCheckIns.at(-1)!.status.replace('-', ' ')}</span>}
                      </div>
                    </div>

                    {/* Actions — hidden while selecting */}
                    <div
                      className={`flex items-center space-x-1 flex-shrink-0 ${selection.active ? 'hidden' : ''}`}
                      onClick={e => e.stopPropagation()}
                    >
                      <IconButton
                        icon={Pencil}
                        label="Edit"
                        size="sm"
                        tone="primary"
                        onClick={() => handleEdit(goal)}
                        title="Edit"
                      />
                      {goal.status === 'Active' && (
                        <>
                          <IconButton
                            icon={CheckCircle}
                            label="Complete"
                            size="sm"
                            tone="success"
                            onClick={() => handleCompleteGoal(goal.id)}
                            title="Complete"
                          />
                          <IconButton
                            icon={Archive}
                            label="Archive"
                            size="sm"
                            tone="warning"
                            onClick={() => handleArchiveGoal(goal.id)}
                            title="Archive"
                          />
                        </>
                      )}
                      {(goal.status === 'Completed' || goal.status === 'Archived') && (
                        <IconButton
                          icon={RotateCcw}
                          label="Reactivate"
                          size="sm"
                          tone="info"
                          onClick={() => reactivateGoal(goal.id)}
                          title="Reactivate"
                        />
                      )}
                      <IconButton
                        icon={Trash2}
                        label="Delete"
                        size="sm"
                        tone="danger"
                        onClick={() => handleDeleteGoal(goal.id)}
                        title="Delete"
                      />
                    </div>
                  </div>
                </div>
                
                {/* Sub-goals (expanded) */}
                {hasChildren && isExpanded && (
                  <div className="ml-8 mt-2 space-y-2 border-l border-[var(--rule-strong)] pl-4">
                    {subGoals.map((subGoal) => (
                      <div key={subGoal.id}>
                        <GoalCard
                          goal={subGoal}
                          progress={getGoalProgress(subGoal)}
                          linkedTasksCount={getLinkedTasks(subGoal).length}
                          completedTasksCount={getCompletedTasksCount(subGoal)}
                          onComplete={handleCompleteGoal}
                          onArchive={handleArchiveGoal}
                          onReactivate={reactivateGoal}
                          onDelete={handleDeleteGoal}
                          onClick={(g) => setSelectedGoalId(g.id)}
                          onEdit={handleEdit}
                          onRename={(goalId, title) => updateGoal(goalId, { title })}
                          {...selectionProps(subGoal.id)}
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Goal Form Modal */}
      <GoalForm
        isOpen={isFormOpen}
        onSubmit={editingGoal ? handleUpdateGoal : handleCreateGoal}
        onCancel={handleCloseForm}
        editingGoal={editingGoal}
        availableParentGoals={goals}
      />

      {/* Goal Detail Modal */}
      {selectedGoal && (
        <GoalDetail
          isOpen={!!selectedGoal}
          goal={selectedGoal}
          progress={getGoalProgress(selectedGoal)}
          allTasks={tasks}
          linkedTasks={getLinkedTasks(selectedGoal)}
          linkedHabits={habits.filter(h => h.goalId === selectedGoal.id)}
          onClose={() => setSelectedGoalId(null)}
          onLinkTask={handleLinkTask}
          onUnlinkTask={handleUnlinkTask}
          onUpdateGoal={updateGoal}
          onToggleTaskComplete={(taskId) => {
            const task = tasks.find(t => t.id === taskId);
            if (task?.status === 'Completed') {
              uncompleteTask(taskId);
            } else {
              completeTask(taskId);
              if (task) {
                recordTaskCompletion(task.category, task.xpValue);
                updateStreak();
                if (task.goalId && !task.isRecurring) {
                  addXPToGoal(task.goalId, task.xpValue || 10);
                }
                setTimeout(() => checkAndUnlockAchievements(), 100);
              }
            }
          }}
        />
      )}

      <BulkActionBar
        count={selection.count}
        itemLabel="goal"
        allSelected={selection.allSelected}
        onSelectAll={selection.selectAll}
        onDelete={handleBulkDelete}
        onClear={selection.clear}
      >
        <BulkEditMenu fields={GOAL_BULK_FIELDS} onApply={handleBulkEdit} />
      </BulkActionBar>
    </div>
  );
}
