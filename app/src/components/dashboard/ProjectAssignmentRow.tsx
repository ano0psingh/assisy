import { CalendarMinus, Check, Pencil, Play } from 'lucide-react';
import type { ProjectTask, WorkItemStatus } from '../../types';

interface ProjectAssignmentRowProps {
  task: ProjectTask;
  projectName?: string;
  subProjectName?: string;
  onAdvanceStatus: (status: WorkItemStatus) => void;
  onEdit: () => void;
  onOpenProject: () => void;
  onRemoveFromToday: () => void;
}

function formatTime(time: string) {
  return new Date(`2000-01-01T${time}`).toLocaleTimeString(undefined, {
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function ProjectAssignmentRow({
  task,
  projectName,
  subProjectName,
  onAdvanceStatus,
  onEdit,
  onOpenProject,
  onRemoveFromToday,
}: ProjectAssignmentRowProps) {
  const isDone = task.status === 'Done';
  const nextStatus: WorkItemStatus = task.status === 'Backlog'
    ? 'In Progress'
    : task.status === 'In Progress'
      ? 'Done'
      : 'Backlog';

  return (
    <article className="group rounded-[var(--radius-md)] px-3 transition-colors hover:bg-[var(--surface)]">
      <div className="flex items-center gap-3 border-b border-[var(--rule)] py-3">
        <button
          type="button"
          onClick={() => onAdvanceStatus(nextStatus)}
          aria-label={`${task.status === 'Done' ? 'Reopen' : 'Advance'} "${task.title}"`}
          title={`${task.status} — next: ${nextStatus}`}
          className="-m-3 flex items-center p-3 justify-center text-[var(--ink-muted)]"
        >
          <span className={`flex task-check h-[26px] w-[26px] items-center justify-center rounded-full border-[2.5px] ${
            isDone
              ? 'task-check--done border-[var(--fill)] bg-[var(--fill)] text-[var(--fill-ink)]'
              : task.status === 'In Progress'
                ? 'border-[var(--action)] bg-[var(--action-soft)] text-[var(--action)]'
                : 'border-[var(--control-rule)]'
          }`}>
            {isDone ? <Check size={15} strokeWidth={4} /> : task.status === 'In Progress' ? <Play size={9} fill="currentColor" /> : null}
          </span>
        </button>

        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={onEdit}
            className={`line-clamp-2 text-left text-[1.0625rem] font-semibold leading-snug hover:text-[var(--action)] ${isDone ? 'text-[var(--ink-muted)] line-through' : 'text-[var(--ink)]'}`}
          >
            {task.title}
          </button>
          <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--ink-muted)]">
            <button type="button" onClick={onOpenProject} className="font-medium text-[var(--action)] hover:underline">
              {projectName || 'Project'}{subProjectName ? ` / ${subProjectName}` : ''}
            </button>
            <span>{task.status}</span>
            {(task.scheduledTime || task.durationMinutes) && (
              <span className="tabular-nums">
                {task.scheduledTime ? formatTime(task.scheduledTime) : 'Flexible'}
                {task.durationMinutes ? ` · ${task.durationMinutes} min` : ''}
              </span>
            )}
            {task.priority === 'High' && <span>High priority</span>}
          </div>
        </div>

        <div className="flex flex-shrink-0 items-center">
          <button
            type="button"
            onClick={onEdit}
            aria-label={`Edit "${task.title}"`}
            title="Edit task"
            className="flex min-h-12 min-w-12 items-center justify-center rounded-md text-[var(--ink-muted)] hover:bg-[var(--state-hover)] hover:text-[var(--action)]"
          >
            <Pencil size={15} />
          </button>
          <button
            type="button"
            onClick={onRemoveFromToday}
            aria-label={`Remove "${task.title}" from Today`}
            title="Remove from Today"
            className="flex min-h-12 min-w-12 items-center justify-center rounded-md text-[var(--ink-muted)] hover:bg-[var(--state-hover)] hover:text-[var(--ink)]"
          >
            <CalendarMinus size={16} />
          </button>
        </div>
      </div>
    </article>
  );
}
