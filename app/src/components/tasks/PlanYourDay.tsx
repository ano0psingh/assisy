import { useState } from 'react';
import type { Task } from '../../types';
import { Search, Plus, Check, Flame, CalendarDays, Minus, FolderKanban } from 'lucide-react';
import { getLocalDateString, getScheduledDate, getScheduledStartMinute } from '../../lib/dateUtils';
import { Button, IconButton } from '../ui';
import { ExpandableModal } from '../common/ExpandableModal';

interface PlanYourDayProps {
  isOpen: boolean;
  onClose: () => void;
  todaysTasks: Task[];
  suggestedTasks: Task[];
  onScheduleToday: (taskId: string) => void;
  onUnschedule: (taskId: string) => void;
}

export function PlanYourDay({
  isOpen,
  onClose,
  todaysTasks,
  suggestedTasks,
  onScheduleToday,
  onUnschedule,
}: PlanYourDayProps) {
  const [search, setSearch] = useState('');

  if (!isOpen) return null;

  const todayStr = getLocalDateString();

  const sortedTodayTasks = [...todaysTasks].sort((a, b) => {
    const aStart = getScheduledStartMinute(a);
    const bStart = getScheduledStartMinute(b);
    if (aStart !== null && bStart !== null) return aStart - bStart;
    if (aStart !== null) return -1;
    if (bStart !== null) return 1;
    return a.priority === b.priority ? 0 : a.priority === 'High' ? -1 : 1;
  });

  const backlogTasks = suggestedTasks.filter(t => t.inbox !== true && t.status !== 'Completed');
  const filteredSuggested = search.trim()
    ? backlogTasks.filter(t => t.title.toLowerCase().includes(search.toLowerCase()))
    : backlogTasks;

  return (
    <ExpandableModal
      isOpen={isOpen}
      onClose={onClose}
      title="Plan Your Day"
      icon={<CalendarDays className="h-5 w-5" />}
      maxWidth="max-w-lg"
      footer={
        <div className="flex items-center justify-between gap-3">
          <p className="text-sm text-[var(--ink-muted)]">
            Tap a task to add it to today
          </p>
          <Button variant="primary" onClick={onClose}>
            Done
          </Button>
        </div>
      }
    >
      {() => (
        <>
          <p className="px-6 pb-4 font-medium tabular-nums text-[var(--ink-muted)]">
            {new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}
            {', '}{todaysTasks.length} {todaysTasks.length === 1 ? 'task' : 'tasks'} planned
          </p>
        <div className="flex-1 overflow-y-auto">
          {/* Today's tasks */}
          {todaysTasks.length > 0 && (
            <section className="px-6 pb-6">
              <h3 className="mb-1 text-lg">Today</h3>
              <div className="divide-y divide-[var(--rule)]">
                {sortedTodayTasks.map(task => {
                  const isExplicitlyScheduled = getScheduledDate(task) === todayStr;
                  return (
                  <div key={task.id} className="flex min-h-14 items-center gap-3">
                    {task.id.startsWith('pt-')
                      ? <FolderKanban size={16} className="shrink-0 text-[var(--action)]" aria-hidden="true" />
                      : <Check size={16} className="shrink-0 text-[var(--action)]" aria-hidden="true" />}
                    <span className="min-w-0 flex-1 truncate font-medium text-[var(--ink)]">{task.title}</span>
                    <span className="text-sm tabular-nums text-[var(--ink-muted)]">
                      {task.scheduledTime
                        ? new Date(`2000-01-01T${task.scheduledTime}`).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
                        : task.isRecurring ? 'Repeats' : isExplicitlyScheduled ? 'Any time' : task.status === 'Carried Forward' ? 'From before' : 'Due'}
                    </span>
                    {isExplicitlyScheduled && (
                      <IconButton
                        icon={Minus}
                        label="Unschedule"
                        size="sm"
                        tone="danger"
                        className="-mr-1"
                        onClick={() => onUnschedule(task.id)}
                      />
                    )}
                  </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Backlog — add to today */}
          <section className="px-6 pb-6">
            <h3 className="mb-1 text-lg">Add from your list</h3>

            {backlogTasks.length > 5 && (
              <div className="my-2 flex h-12 items-center gap-3 rounded-full bg-[var(--surface-inset)] px-4 focus-within:shadow-[0_0_0_3px_var(--focus)]">
                <Search size={18} className="text-[var(--ink-muted)]" aria-hidden="true" />
                <input
                  type="text"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Search tasks"
                  aria-label="Search tasks"
                  className="h-full min-w-0 flex-1 bg-transparent text-[var(--ink)] outline-none placeholder:text-[var(--ink-muted)]"
                />
              </div>
            )}

            <div className="divide-y divide-[var(--rule)]">
              {filteredSuggested.map(task => (
                <button
                  key={task.id}
                  onClick={() => onScheduleToday(task.id)}
                  className="flex min-h-14 w-full items-center gap-3 text-left text-[var(--ink)] transition-colors hover:text-[var(--action)]"
                >
                  <Plus size={16} className="shrink-0 text-[var(--action)]" aria-hidden="true" />
                  <span className="min-w-0 flex-1 truncate font-medium">{task.title}</span>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    {task.priority === 'High' && <Flame size={14} className="text-[var(--ink-muted)]" aria-label="High priority" />}
                    {task.dueDate && (
                      <span className="flex items-center gap-1 text-sm text-[var(--ink-muted)]">
                        <CalendarDays size={14} aria-hidden="true" />
                        {new Date(task.dueDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}
                      </span>
                    )}
                    <span className="text-sm text-[var(--ink-muted)]">{task.category}</span>
                  </div>
                </button>
              ))}
              {filteredSuggested.length === 0 && (
                <p className="py-3 text-[var(--ink-muted)]">
                  {search ? `No tasks match "${search}"` : 'Everything on your list is planned.'}
                </p>
              )}
            </div>
          </section>
        </div>
        </>
      )}
    </ExpandableModal>
  );
}
