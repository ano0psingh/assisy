import { useMemo, useState, type DragEvent } from 'react';
import type { Goal, Project, Task, TaskCategory } from '../../types';
import { isUnscheduledTask } from '../../lib/calendarScheduling';

interface UnscheduledTaskSidebarProps {
  tasks: Task[];
  goals: Goal[];
  projects: Project[];
  onOpenTask: (task: Task) => void;
}

/** Below this many tasks, reading the list is quicker than filtering it. */
const FILTER_FROM = 6;

type CategoryFilter = 'All' | TaskCategory;

function deadlineTime(task: Task): number {
  const time = task.dueDate ? new Date(task.dueDate).getTime() : Number.POSITIVE_INFINITY;
  return Number.isNaN(time) ? Number.POSITIVE_INFINITY : time;
}

export function UnscheduledTaskSidebar({
  tasks,
  goals,
  projects,
  onOpenTask,
}: UnscheduledTaskSidebarProps) {
  const [category, setCategory] = useState<CategoryFilter>('All');
  const [context, setContext] = useState('all');

  const contextOptions = useMemo(() => {
    const usedGoalIds = new Set(tasks.map((task) => task.goalId).filter(Boolean));
    const usedProjectNames = new Set(
      projects
        .filter((project) => tasks.some((task) => task.id.startsWith('pt-') && task.title.endsWith(`(${project.title})`)))
        .map((project) => project.title),
    );
    return [
      ...goals.filter((goal) => usedGoalIds.has(goal.id)).map((goal) => ({
        value: `goal:${goal.id}`,
        label: `Goal: ${goal.title}`,
      })),
      ...projects.filter((project) => usedProjectNames.has(project.title)).map((project) => ({
        value: `project:${project.title}`,
        label: `Project: ${project.title}`,
      })),
    ];
  }, [goals, projects, tasks]);

  const showFilters = tasks.filter(isUnscheduledTask).length >= FILTER_FROM;

  const unscheduledTasks = useMemo(() => tasks
    .filter(isUnscheduledTask)
    .filter((task) => category === 'All' || task.category === category)
    .filter((task) => {
      if (context === 'all') return true;
      if (context.startsWith('goal:')) return task.goalId === context.slice(5);
      if (context.startsWith('project:')) {
        return task.id.startsWith('pt-') && task.title.endsWith(`(${context.slice(8)})`);
      }
      return true;
    })
    .sort((a, b) => (
      deadlineTime(a) - deadlineTime(b)
      || Number(b.priority === 'High') - Number(a.priority === 'High')
      || a.title.localeCompare(b.title)
    )), [category, context, tasks]);

  const startDrag = (event: DragEvent<HTMLDivElement>, taskId: string) => {
    event.dataTransfer.setData('text/plain', taskId);
    event.dataTransfer.effectAllowed = 'move';
  };

  return (
    <aside aria-label="Backlog tasks">
      <h2 className="section-title mb-2 hidden lg:block">Not scheduled</h2>
      <div className="panel px-6 py-2">
      {showFilters && <div className={`my-3 grid gap-2 ${contextOptions.length > 0 ? 'grid-cols-2' : 'grid-cols-1'}`}>
        <label className="text-xs font-medium text-[var(--ink-secondary)]">
          Category
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value as CategoryFilter)}
            className="ui-field-control mt-1 min-h-10 w-full px-2 text-xs"
          >
            {(['All', 'Personal', 'Financial', 'Professional'] as const).map((value) => (
              <option key={value} value={value}>{value}</option>
            ))}
          </select>
        </label>
        {contextOptions.length > 0 && (
          <label className="text-xs font-medium text-[var(--ink-secondary)]">
            Context
            <select
              value={context}
              onChange={(event) => setContext(event.target.value)}
              className="ui-field-control mt-1 min-h-10 w-full px-2 text-xs"
            >
              <option value="all">All contexts</option>
              {contextOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>
          </label>
        )}
      </div>}

      {unscheduledTasks.length === 0 ? (
        <p className="py-3 text-[var(--ink-muted)]">Everything has a time.</p>
      ) : (
        <ul className="max-h-72 divide-y divide-[var(--rule)] overflow-y-auto pr-1 lg:max-h-[36rem]">
          {unscheduledTasks.map((task) => (
            <li key={task.id}>
              <div
                draggable
                onDragStart={(event) => startDrag(event, task.id)}
                className="flex cursor-grab items-center gap-2 py-2"
              >
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold leading-snug">{task.title}</p>
                    {task.dueDate && (
                      <p className="mt-1 text-sm text-[var(--ink-muted)]">
                        Due {new Date(task.dueDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenTask(task)}
                    className="ui-control min-h-12 shrink-0 px-3 text-sm font-semibold text-[var(--action)] hover:bg-[var(--action-soft)]"
                    aria-label={`Schedule ${task.title}`}
                  >
                    Schedule
                  </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      </div>
    </aside>
  );
}
