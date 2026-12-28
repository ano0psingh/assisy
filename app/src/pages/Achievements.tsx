import { createElement, useMemo, useState, useEffect } from 'react';
import { Ring } from '../components/ui/Ring';
import { Trophy, Star, Flame, Zap, Target, Award, Crown, Medal, TrendingUp, Sparkles, Calendar, Clock, Sunrise, Moon, Brain, X, Gem, Shield, Swords, BookOpen, Heart, Rocket, ListFilter, Check } from 'lucide-react';
import { useGamification } from '../context/GamificationContext';
import { useAuth } from '../context/AuthContext';
import { useTaskContext } from '../context/TaskContext';
import { useProjectContext } from '../context/ProjectContext';
import { useDialogFocus } from '../hooks/useDialogFocus';
import { setOverlayEnvironment } from '../lib/overlayEnvironment';
import { getLocalDateString } from '../lib/dateUtils';
import { getDayActivity } from '../lib/weekActivity';
import { saveSettings } from '../store/unifiedStore';
import type { Achievement, UserStats } from '../types';

// ============ TITLES SYSTEM ============
const UNLOCKABLE_TITLES: { id: string; title: string; achievementId: string; rarity: 'common' | 'rare' | 'epic' | 'legendary' }[] = [
  { id: 'newcomer', title: 'Newcomer', achievementId: 'first-blood', rarity: 'common' },
  { id: 'task-initiate', title: 'Task Initiate', achievementId: 'getting-started', rarity: 'common' },
  { id: 'warrior', title: 'Warrior', achievementId: 'task-warrior', rarity: 'rare' },
  { id: 'centurion', title: 'Centurion', achievementId: 'centurion', rarity: 'rare' },
  { id: 'task-master', title: 'Task Master', achievementId: 'task-master', rarity: 'epic' },
  { id: 'flame-keeper', title: 'Flame Keeper', achievementId: 'on-fire', rarity: 'common' },
  { id: 'unstoppable', title: 'Unstoppable', achievementId: 'unstoppable', rarity: 'rare' },
  { id: 'iron-will', title: 'Iron Will', achievementId: 'iron-discipline', rarity: 'epic' },
  { id: 'discipline-legend', title: 'Discipline Legend', achievementId: 'discipline-legend', rarity: 'legendary' },
  { id: 'planner', title: 'The Planner', achievementId: 'day-planner', rarity: 'common' },
  { id: 'architect', title: 'Architect', achievementId: 'planner-architect', rarity: 'epic' },
  { id: 'early-riser', title: 'Early Riser', achievementId: 'early-bird', rarity: 'common' },
  { id: 'night-owl', title: 'Night Owl', achievementId: 'night-owl', rarity: 'common' },
  { id: 'perfectionist', title: 'Perfectionist', achievementId: 'perfectionist', rarity: 'rare' },
  { id: 'grandmaster', title: 'Grandmaster', achievementId: 'level-50', rarity: 'legendary' },
  { id: 'legend', title: 'Living Legend', achievementId: 'legendary-dedication', rarity: 'legendary' },
];

// ============ HIDDEN/SECRET ACHIEVEMENTS ============
const SECRET_ACHIEVEMENTS = new Set([
  'midnight-warrior',    // Secret: Complete tasks at midnight
  'perfect-month',       // Secret: 30 days flawless
  'legendary-dedication', // Secret: 100 day streak
  'task-master',         // Secret: 500 tasks
  'xp-10000',           // Secret: 10k XP
]);

// ============ DAILY CHALLENGES SYSTEM ============
const DAILY_CHALLENGES = [
  { id: 'early-start', name: 'Early Start', description: 'Complete a task before 9 AM', xpReward: 25, icon: Sunrise, requirement: { type: 'early_task', value: 1 } },
  { id: 'triple-threat', name: 'Triple Threat', description: 'Complete 3 tasks today', xpReward: 30, icon: Target, requirement: { type: 'tasks_today', value: 3 } },
  { id: 'planning-pro', name: 'Planning Pro', description: 'Plan your day before noon', xpReward: 20, icon: Calendar, requirement: { type: 'plan_day', value: 1 } },
  { id: 'focus-hour', name: 'Focus Hour', description: 'Work for 1 hour without breaks', xpReward: 35, icon: Clock, requirement: { type: 'focus_time', value: 60 } },
  { id: 'goal-getter', name: 'Goal Getter', description: 'Make progress on a goal', xpReward: 25, icon: Trophy, requirement: { type: 'goal_progress', value: 1 } },
  { id: 'streak-keeper', name: 'Streak Keeper', description: 'Maintain your daily streak', xpReward: 15, icon: Flame, requirement: { type: 'maintain_streak', value: 1 } },
  { id: 'night-shift', name: 'Night Shift', description: 'Complete a task after 8 PM', xpReward: 20, icon: Moon, requirement: { type: 'late_task', value: 1 } },
  { id: 'five-alive', name: 'Five Alive', description: 'Complete 5 tasks today', xpReward: 50, icon: Star, requirement: { type: 'tasks_today', value: 5 } },
];

// Get today's challenges (rotates daily based on date)
const getTodaysChallenges = () => {
  const today = new Date();
  const dayOfYear = Math.floor((today.getTime() - new Date(today.getFullYear(), 0, 0).getTime()) / (1000 * 60 * 60 * 24));
  const shuffled = [...DAILY_CHALLENGES].sort((a, b) => {
    const hashA = (dayOfYear * 31 + a.id.charCodeAt(0)) % 100;
    const hashB = (dayOfYear * 31 + b.id.charCodeAt(0)) % 100;
    return hashA - hashB;
  });
  return shuffled.slice(0, 3); // Return 3 daily challenges
};

// ============ SOUND EFFECTS SYSTEM ============
const SOUND_ENABLED_KEY = 'achievement_sounds_enabled';
const playSound = (type: 'unlock' | 'click' | 'rare' | 'legendary') => {
  if (typeof window === 'undefined') return;
  const enabled = localStorage.getItem(SOUND_ENABLED_KEY) !== 'false';
  if (!enabled) return;

  // Using Web Audio API for simple sounds
  try {
    const AudioContextCtor = window.AudioContext
      ?? (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextCtor) return;
    const audioContext = new AudioContextCtor();
    const oscillator = audioContext.createOscillator();
    const gainNode = audioContext.createGain();

    oscillator.connect(gainNode);
    gainNode.connect(audioContext.destination);

    // Different sounds for different events
    switch (type) {
      case 'legendary':
        oscillator.frequency.setValueAtTime(523.25, audioContext.currentTime); // C5
        oscillator.frequency.setValueAtTime(659.25, audioContext.currentTime + 0.1); // E5
        oscillator.frequency.setValueAtTime(783.99, audioContext.currentTime + 0.2); // G5
        oscillator.frequency.setValueAtTime(1046.50, audioContext.currentTime + 0.3); // C6
        gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.5);
        oscillator.start(audioContext.currentTime);
        oscillator.stop(audioContext.currentTime + 0.5);
        break;
      case 'rare':
        oscillator.frequency.setValueAtTime(440, audioContext.currentTime); // A4
        oscillator.frequency.setValueAtTime(554.37, audioContext.currentTime + 0.1); // C#5
        oscillator.frequency.setValueAtTime(659.25, audioContext.currentTime + 0.2); // E5
        gainNode.gain.setValueAtTime(0.25, audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.35);
        oscillator.start(audioContext.currentTime);
        oscillator.stop(audioContext.currentTime + 0.35);
        break;
      case 'unlock':
        oscillator.frequency.setValueAtTime(392, audioContext.currentTime); // G4
        oscillator.frequency.setValueAtTime(523.25, audioContext.currentTime + 0.1); // C5
        gainNode.gain.setValueAtTime(0.2, audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.2);
        oscillator.start(audioContext.currentTime);
        oscillator.stop(audioContext.currentTime + 0.2);
        break;
      case 'click':
        oscillator.frequency.setValueAtTime(800, audioContext.currentTime);
        gainNode.gain.setValueAtTime(0.1, audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.05);
        oscillator.start(audioContext.currentTime);
        oscillator.stop(audioContext.currentTime + 0.05);
        break;
    }
  } catch {
    // Audio not supported, fail silently
  }
};

// ============ CONFETTI COMPONENT ============
function Confetti({ active }: { active: boolean }) {
  if (!active) return null;

  const particles = Array.from({ length: 50 }, (_, i) => ({
    id: i,
    x: (i * 37) % 100,
    delay: (i % 6) * 0.08,
    duration: 1 + (i % 8) * 0.12,
    color: ['var(--fill)', 'var(--fill-deep)', '#ffffff'][i % 3],
  }));

  return (
    <div className="fixed inset-0 pointer-events-none z-[100] overflow-hidden motion-reduce:hidden">
      {particles.map((p) => (
        <div
          key={p.id}
          className="absolute w-3 h-3 rounded-sm animate-confetti"
          style={{
            left: `${p.x}%`,
            backgroundColor: p.color,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.duration}s`,
          }}
        />
      ))}
    </div>
  );
}

// Achievement tier based on XP reward
const getTier = (xpReward: number): 'bronze' | 'silver' | 'gold' | 'platinum' | 'legendary' => {
  if (xpReward >= 1000) return 'legendary';
  if (xpReward >= 500) return 'platinum';
  if (xpReward >= 250) return 'gold';
  if (xpReward >= 100) return 'silver';
  return 'bronze';
};

// ============ PROGRESS PREDICTION ============
const getProgressPrediction = (achievement: Achievement, _userStats: UserStats, currentXP: number, currentLevel: number): string | null => {
  if (achievement.isUnlocked) return null;

  const req = achievement.requirement;
  const remaining = (req.value || 0) - ((req as { current?: number }).current ?? 0);

  if (remaining <= 0) return null;

  switch (req.type) {
    case 'tasks_completed':
      return `${remaining} more task${remaining === 1 ? '' : 's'} to go`;
    case 'streak_days':
      return `${remaining} more day${remaining === 1 ? '' : 's'} streak needed`;
    case 'goals_completed':
      return `${remaining} more goal${remaining === 1 ? '' : 's'} to complete`;
    case 'level_reached': {
      const levelsNeeded = (req.value || 0) - currentLevel;
      return levelsNeeded > 0 ? `Reach level ${req.value}` : null;
    }
    case 'xp_earned': {
      const xpNeeded = (req.value || 0) - currentXP;
      return xpNeeded > 0 ? `${xpNeeded.toLocaleString()} more XP needed` : null;
    }
    case 'days_active':
      return `${remaining} more active day${remaining === 1 ? '' : 's'}`;
    case 'tasks_in_day':
      return `Complete ${req.value} tasks in one day`;
    case 'early_tasks':
      return `${remaining} more early task${remaining === 1 ? '' : 's'}`;
    case 'late_tasks':
      return `${remaining} more late task${remaining === 1 ? '' : 's'}`;
    default:
      return null;
  }
};

type AchievementSetId = 'discipline' | 'momentum' | 'planning' | 'creation' | 'mastery' | 'timing';

const ACHIEVEMENT_SETS: Record<AchievementSetId, { label: string; description: string; icon: typeof Star; ids: string[] }> = {
  discipline: {
    label: 'Discipline',
    description: 'Streaks, consistency, and long-term commitment.',
    icon: Shield,
    ids: [
      'on-fire',
      'unstoppable',
      'month-warrior',
      'iron-discipline',
      'discipline-legend',
      'weekly-warrior',
      'fortnight-fighter',
      'monthly-master',
      'legendary-dedication',
      'regular',
      'committed',
      'dedicated',
      'veteran',
    ],
  },
  momentum: {
    label: 'Momentum',
    description: 'High-output days and sustained execution.',
    icon: TrendingUp,
    ids: [
      'productive-day',
      'productivity-streak',
      'productivity-machine',
      'productive-month',
      'productive-legend',
      'perfect-day',
      'perfectionist',
      'perfect-week',
      'flawless-execution',
      'perfect-month',
    ],
  },
  planning: {
    label: 'Planning',
    description: 'Intentional work: plan first, win more.',
    icon: Calendar,
    ids: ['day-planner', 'organized-mind', 'planner-consistency', 'master-planner', 'planner-architect'],
  },
  creation: {
    label: 'Creation',
    description: 'Build systems, not just days.',
    icon: BookOpen,
    ids: ['creator', 'task-architect', 'prolific-planner', 'focus-mode', 'daily-driver', 'focus-champion'],
  },
  mastery: {
    label: 'Mastery',
    description: 'Levels and growth milestones.',
    icon: Crown,
    ids: ['level-5', 'level-10', 'level-25', 'level-50', 'xp-1000', 'xp-5000', 'xp-10000'],
  },
  timing: {
    label: 'Timing',
    description: 'Own your schedule. Win the edges.',
    icon: Sunrise,
    ids: ['early-bird', 'sunrise-champion', 'night-owl', 'midnight-warrior'],
  },
};

// Complete lore for ALL achievements
const ACHIEVEMENT_LORE: Record<string, string> = {
  // TASK MILESTONES
  'first-blood': 'A single strike. A new path begins.',
  'getting-started': 'Ten steps forward. Momentum ignites.',
  'task-warrior': 'Fifty victories. The warrior emerges.',
  'centurion': 'A hundred conquests. Legend in the making.',
  'task-master': 'Five hundred quests. True mastery achieved.',

  // STREAKS
  'welcome-back': 'You returned. That takes courage.',
  'on-fire': 'Three days ablaze. The flame grows.',
  'weekly-warrior': 'Seven suns. Seven victories.',
  'month-warrior': 'A full moon cycle. Iron will.',
  'iron-discipline': 'Sixty days forged in fire.',
  'discipline-legend': 'Ninety sunrises. Living legend.',
  'legendary-dedication': 'A hundred dawns. Immortal dedication.',

  'day-planner': 'Your first blueprint. Clarity begins.',
  'master-planner': 'Twenty-five strategies. Master tactician.',
  'planner-architect': 'Fifty blueprints. Architect of destiny.',

  'productive-day': 'Five tasks crushed. A productive dawn.',
  'productivity-machine': 'Seven days of output. Machine mode.',
  'productive-legend': 'Sixty days of fire. Legend status.',
  'perfect-month': 'Thirty flawless days. Godlike precision.',

  'early-bird': 'Dawn conquered. Victory before sunrise.',
  'night-owl': 'Midnight mastery. The night is yours.',

  'unstoppable': 'Two weeks of fury. Unstoppable force.',
  'fortnight-fighter': 'Fourteen dawns. Unbroken resolve.',
  'monthly-master': 'Thirty days of dominance.',

  // DAYS ACTIVE
  'regular': 'Seven days of presence. Consistency awakens.',
  'committed': 'Fourteen visits. Commitment solidifies.',
  'dedicated': 'Thirty appearances. Dedication defined.',
  'veteran': 'Sixty days logged. Battle-tested warrior.',

  // PLANNING
  'organized-mind': 'Five plans crafted. Order from chaos.',
  'planner-consistency': 'Ten days mapped. The path is clear.',

  // CREATION
  'creator': 'Ten tasks born. The creator awakens.',
  'task-architect': 'Twenty-five constructs. Systems emerge.',
  'prolific-planner': 'Fifty creations. Ideas flow endlessly.',
  'focus-mode': 'Deep work initiated. Distractions fade.',
  'daily-driver': 'Five days of adding. Momentum builds.',
  'focus-champion': 'Focus mastered. The mind is sharp.',

  // PRODUCTIVITY
  'productivity-streak': 'Three high-output days. The streak lives.',
  'productive-month': 'Thirty productive suns. Relentless.',
  'perfect-day': 'Every task done. Flawless execution.',
  'perfectionist': 'Three perfect days. Excellence standard.',
  'flawless-execution': 'Seven days without flaw. Perfection.',
  'perfect-week': 'Seven perfect suns. Untouchable.',

  // TIMING
  'sunrise-champion': 'Ten early mornings. Master of dawn.',
  'midnight-warrior': 'Ten late nights. Shadow warrior.',

  // GOALS
  'goal-setter': 'First goal achieved. Vision realized.',
  'goal-crusher': 'Five goals conquered. Unstoppable force.',
  'goal-master': 'Twenty-five victories. Goal master ascends.',

  // MASTERY & LEVELS
  'level-5': 'Level 5 reached. The apprentice rises.',
  'level-10': 'Level 10 unlocked. Journeyman status.',
  'level-25': 'Level 25 achieved. Expert tier unlocked.',
  'level-50': 'Level 50 mastered. Grandmaster emerges.',
  'xp-1000': 'One thousand XP. Power accumulates.',
  'xp-5000': 'Five thousand XP. Strength overflows.',
  'xp-10000': 'Ten thousand XP. Legendary power.',
};

type QuestObjective = {
  label: string;
  current: number;
  target: number;
  percent: number; // 0-100
};

function getQuestObjective(
  achievement: Achievement,
  userStats: UserStats,
  getTotalLevel: () => number,
): QuestObjective {
  const req = achievement.requirement;
  const target = req.value || 1;
  let current = 0;

  switch (req.type) {
    case 'tasks_completed':
      current = userStats.totalTasksCompleted;
      break;
    case 'streak_days':
      current = userStats.longestStreak;
      break;
    case 'goals_completed':
      current = userStats.goalsCompleted;
      break;
    case 'level_reached':
      current = getTotalLevel();
      break;
    case 'xp_earned':
      current = userStats.totalXPEarned;
      break;
    case 'login_streak':
      current = userStats.longestLoginStreak;
      break;
    case 'days_active':
      current = userStats.totalDaysActive;
      break;
    case 'days_planned':
      current = userStats.totalDaysPlanned;
      break;
    case 'tasks_created':
      current = userStats.totalTasksCreated;
      break;
    case 'tasks_added_today':
      current = userStats.tasksAddedToToday;
      break;
    case 'productive_days':
      current = userStats.productiveDays;
      break;
    case 'perfect_days':
      current = userStats.perfectDays;
      break;
    case 'early_bird':
      current = userStats.earlyBirdCount;
      break;
    case 'night_owl':
      current = userStats.nightOwlCount;
      break;
    default:
      current = 0;
  }

  const percent = Math.min(100, Math.floor((current / target) * 100));
  const label = achievement.description;
  return { label, current, target, percent };
}
// Tier colors and styles
// Map achievement icons with better icons
const getAchievementIcon = (achievement: Achievement) => {
  const iconMap: Record<string, typeof Star> = {
    'first-blood': Swords,
    'getting-started': Rocket,
    'task-warrior': Shield,
    'centurion': Medal,
    'task-master': Crown,
    'welcome-back': Heart,
    'weekly-warrior': Flame,
    'fortnight-fighter': TrendingUp,
    'monthly-master': Trophy,
    'legendary-dedication': Gem,
    'on-fire': Flame,
    'unstoppable': Zap,
    'month-warrior': Medal,
    'iron-discipline': Shield,
    'discipline-legend': Crown,
    'day-planner': Calendar,
    'organized-mind': Brain,
    'master-planner': Target,
    'planner-consistency': Calendar,
    'planner-architect': Award,
    'creator': BookOpen,
    'task-architect': Award,
    'prolific-planner': Sparkles,
    'focus-mode': Target,
    'daily-driver': Rocket,
    'focus-champion': Crown,
    'productive-day': Star,
    'productivity-streak': TrendingUp,
    'productivity-machine': Zap,
    'productive-month': TrendingUp,
    'productive-legend': Zap,
    'perfect-day': Gem,
    'perfectionist': Sparkles,
    'flawless-execution': Crown,
    'perfect-week': Star,
    'perfect-month': Trophy,
    'early-bird': Sunrise,
    'sunrise-champion': Sunrise,
    'night-owl': Moon,
    'midnight-warrior': Moon,
    'goal-setter': Target,
    'goal-crusher': Zap,
    'goal-master': Trophy,
    'level-5': TrendingUp,
    'level-10': Award,
    'level-25': Medal,
    'level-50': Crown,
    'xp-1000': Sparkles,
    'xp-5000': Gem,
    'xp-10000': Crown,
    'regular': Calendar,
    'committed': Heart,
    'dedicated': Shield,
    'veteran': Trophy,
  };
  return iconMap[achievement.id] || Star;
};

// ============ COLLECTION SUMMARY ============
function HeroBanner({
  unlocked,
  total,
  title,
  equippedTitle,
  unlockedTitles,
  onTitleChange,
  nextReward,
}: {
  unlocked: number;
  total: number;
  title: string;
  equippedTitle: string;
  unlockedTitles: typeof UNLOCKABLE_TITLES;
  onTitleChange: (titleId: string) => void;
  nextReward: { name: string; xpNeeded: number } | null;
}) {
  const equipped = unlockedTitles.find(t => t.id === equippedTitle);

  return (
    <section aria-label="Your collection" className="panel flex flex-wrap items-center gap-6 p-6 md:gap-8 md:p-8">
      <div className="relative w-24 shrink-0 md:w-36">
        <Ring value={total ? unlocked / total : 0} size={100} stroke={12} className="w-full" />
        <p className="absolute inset-0 grid place-content-center text-center">
          <span className="big-number text-4xl md:text-6xl">{unlocked}</span>
          <span className="mt-1 text-xs font-semibold text-[var(--ink-muted)] md:text-sm">of {total}</span>
        </p>
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="text-2xl md:text-4xl">{equipped?.title ?? title}</h2>
        {nextReward && (
          <p className="mt-2 text-[var(--ink-muted)]">
            Next: {nextReward.name}, {nextReward.xpNeeded.toLocaleString()} XP away
          </p>
        )}
      </div>
      {unlockedTitles.length > 1 && (
        <label className="block w-full text-sm font-semibold text-[var(--ink-muted)] sm:w-48">
          Your title
          <select
            value={equipped ? equippedTitle : ''}
            onChange={event => onTitleChange(event.target.value)}
            className="ui-field-control mt-2 block w-full pl-4 text-base text-[var(--ink)]"
          >
            {!equipped && <option value="" disabled>{title}</option>}
            {unlockedTitles.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
          </select>
        </label>
      )}
    </section>
  );
}

// ============ MILESTONE PATHS ============
function QuestLogRoadmap({ userStats, getTotalLevel }: { userStats: UserStats; getTotalLevel: () => number }) {
  const paths = [
    { id: 'tasks', name: 'Tasks finished', current: userStats.totalTasksCompleted, milestones: [[1, 'First Blood'], [10, 'Getting Started'], [50, 'Task Warrior'], [100, 'Centurion'], [500, 'Task Master']] },
    { id: 'streaks', name: 'Longest streak', current: userStats.longestStreak, milestones: [[3, 'On Fire'], [7, 'Weekly Warrior'], [14, 'Unstoppable'], [30, 'Month Warrior'], [100, 'Legendary']] },
    { id: 'goals', name: 'Goals reached', current: userStats.goalsCompleted, milestones: [[1, 'Goal Setter'], [5, 'Goal Crusher'], [25, 'Goal Master']] },
    { id: 'level', name: 'Level', current: getTotalLevel(), milestones: [[5, 'Level 5'], [10, 'Level 10'], [25, 'Level 25'], [50, 'Level 50']] },
  ] as { id: string; name: string; current: number; milestones: [number, string][] }[];

  return (
    <section className="panel p-6 md:p-8">
      <h2 className="mb-6 text-xl">Milestones</h2>
      <ul className="grid gap-x-12 gap-y-8 md:grid-cols-2">
        {paths.map(path => {
          const next = path.milestones.find(([value]) => path.current < value);
          return (
            <li key={path.id}>
              <div className="flex items-baseline justify-between gap-4">
                <h3 className="text-base font-semibold">{path.name}</h3>
                <span className="big-number text-3xl">{path.current}</span>
              </div>
              <ol className="mt-3 flex gap-1" aria-hidden="true">
                {path.milestones.map(([value], index) => {
                  const from = index ? path.milestones[index - 1][0] : 0;
                  const share = Math.max(0, Math.min(1, (path.current - from) / (value - from)));
                  return <li key={value} className="meter flex-1"><span style={{ width: `${share * 100}%` }} /></li>;
                })}
              </ol>
              <p className="mt-3 text-sm text-[var(--ink-muted)]">
                {next ? `${next[0] - path.current} to go for ${next[1]}` : 'Every milestone reached'}
              </p>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ============ DAILY CHALLENGES ============
function DailyChallenges({ userStats }: { userStats: UserStats }) {
  const { tasks } = useTaskContext();
  const { projectTasks } = useProjectContext();
  const today = getLocalDateString();
  const doneToday = getDayActivity(tasks, projectTasks, [today])[0].done;
  const hoursDone = [...tasks, ...projectTasks]
    .filter(task => task.completedAt && getLocalDateString(new Date(task.completedAt)) === today)
    .map(task => new Date(task.completedAt!).getHours());

  /** Progress as [done, needed], or null when the app has no record of it. */
  const getProgress = ({ requirement }: typeof DAILY_CHALLENGES[number]): [number, number] | null => {
    switch (requirement.type) {
      case 'tasks_today': return [Math.min(doneToday, requirement.value), requirement.value];
      case 'maintain_streak': return [userStats.currentStreak > 0 ? 1 : 0, 1];
      case 'early_task': return [hoursDone.some(hour => hour < 9) ? 1 : 0, 1];
      case 'late_task': return [hoursDone.some(hour => hour >= 20) ? 1 : 0, 1];
      default: return null;
    }
  };

  return (
    <section className="panel p-6 md:p-8">
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="text-xl">Today’s challenges</h2>
        <p className="text-sm text-[var(--ink-muted)]">New ones at midnight</p>
      </div>
      <ul className="space-y-2">
        {getTodaysChallenges().map(challenge => {
          const Icon = challenge.icon;
          const progress = getProgress(challenge);
          const complete = progress !== null && progress[0] >= progress[1];
          return (
            <li key={challenge.id} className="flex min-h-14 items-center gap-4">
              <span className={`grid h-10 w-10 shrink-0 place-content-center rounded-full ${complete ? 'bg-[var(--fill)] text-[var(--fill-ink)]' : 'bg-[var(--surface-inset)] text-[var(--ink-muted)]'}`}>
                {complete ? <Check size={20} strokeWidth={3} aria-hidden="true" /> : <Icon size={20} aria-hidden="true" />}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-semibold text-[var(--ink)]">{challenge.name}</span>
                <span className="block text-sm text-[var(--ink-muted)]">{challenge.description}</span>
              </span>
              {progress && (
                <span className="font-bold tabular-nums text-[var(--ink)]">
                  {complete ? 'Done' : `${progress[0]} of ${progress[1]}`}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ============ ACHIEVEMENT TILE ============
function AchievementCard({
  achievement,
  progress,
  onClick,
  isNew = false,
  prediction,
}: {
  achievement: Achievement;
  progress: number;
  onClick: () => void;
  isNew?: boolean;
  prediction?: string | null;
}) {
  const isUnlocked = achievement.isUnlocked;
  const secret = SECRET_ACHIEVEMENTS.has(achievement.id) && !isUnlocked;

  return (
    <button
      type="button"
      onClick={() => { onClick(); playSound('click'); }}
      className="panel flex min-h-56 w-full flex-col items-start p-6 text-left transition-transform duration-200 hover:-translate-y-1 active:scale-[0.98] motion-reduce:transform-none"
    >
      <span className="relative block h-16 w-16">
        {isUnlocked ? (
          <span className="grid h-16 w-16 place-content-center rounded-full bg-[var(--fill)] text-[var(--fill-ink)]">
            {createElement(getAchievementIcon(achievement), { size: 28, 'aria-hidden': true })}
          </span>
        ) : (
          <>
            <Ring value={secret ? 0 : progress / 100} size={64} stroke={7} className="h-16 w-16" />
            <span className="absolute inset-0 grid place-content-center text-[var(--ink-muted)]">
              {secret
                ? <span className="text-xl font-extrabold">?</span>
                : createElement(getAchievementIcon(achievement), { size: 22, 'aria-hidden': true })}
            </span>
          </>
        )}
      </span>
      <span className="mt-auto block pt-6 font-bold leading-tight text-[var(--ink)]">
        {secret ? 'Secret' : achievement.name}
        {isNew && isUnlocked && <span className="ml-2 text-sm text-[var(--action)]">New</span>}
      </span>
      <span className="mt-1 block text-sm text-[var(--ink-muted)]">
        {isUnlocked ? `+${achievement.xpReward} XP` : secret ? 'Keep going to find out' : prediction ?? `${progress}%`}
      </span>
    </button>
  );
}

// ============ ACHIEVEMENT DETAILS ============
function AchievementModal({
  achievement,
  progress,
  lore,
  objective,
  onClose,
}: {
  achievement: Achievement;
  progress: number;
  lore: string;
  objective: QuestObjective;
  onClose: () => void;
}) {
  const isUnlocked = achievement.isUnlocked;
  const dialogRef = useDialogFocus<HTMLDivElement>(true);

  useEffect(() => {
    setOverlayEnvironment(true);
    return () => setOverlayEnvironment(false);
  }, []);

  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-[60] !m-0 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-[var(--surface-overlay)]" onClick={onClose} />
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="achievement-title"
        tabIndex={-1}
        className="relative w-full max-w-md rounded-[2rem] bg-[var(--surface-raised)] p-6 text-center shadow-[var(--shadow-elevated)] outline-none md:p-8"
      >
        <button type="button" aria-label="Close" onClick={onClose} className="absolute right-3 top-3 grid h-12 w-12 place-content-center rounded-full text-[var(--ink-muted)] transition-colors hover:bg-[var(--surface-inset)] hover:text-[var(--ink)]">
          <X size={20} aria-hidden="true" />
        </button>
        <div className="relative mx-auto w-32">
          <Ring value={isUnlocked ? 1 : progress / 100} size={100} stroke={11} className="w-full" />
          <span className="absolute inset-0 grid place-content-center text-[var(--ink)]">
            {createElement(getAchievementIcon(achievement), { size: 40, 'aria-hidden': true })}
          </span>
        </div>
        <h2 id="achievement-title" className="mt-6 text-3xl">{achievement.name}</h2>
        <p className="mt-2 text-lg text-[var(--ink)]">{achievement.description}</p>
        <p className="mt-2 text-[var(--ink-muted)]">{lore}</p>
        <p className="mt-6 font-semibold tabular-nums text-[var(--ink)]">
          {isUnlocked
            ? achievement.unlockedAt
              ? `Unlocked ${new Date(achievement.unlockedAt).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}`
              : 'Unlocked'
            : `${objective.current} of ${objective.target}`}
        </p>
        <p className="mt-1 text-sm text-[var(--ink-muted)]">
          {isUnlocked ? 'Earned' : 'Worth'} {achievement.xpReward} XP
        </p>
      </div>
    </div>
  );
}

// ============ MAIN ACHIEVEMENTS PAGE ============
export function Achievements() {
  const {
    achievements,
    userStats,
    getUnlockedAchievements,
    getLockedAchievements,
    getAchievementProgress,
    getTotalLevel,
    getTitle,
    getLevelProgress,
  } = useGamification();

  const [statusFilter, setStatusFilter] = useState<'all' | 'unlocked' | 'locked'>('all');
  const [setFilter, setSetFilter] = useState<AchievementSetId | 'all'>('all');
  const [selectedAchievement, setSelectedAchievement] = useState<Achievement | null>(null);
  const [showConfetti, setShowConfetti] = useState(false);
  const [recentCutoff] = useState(() => Date.now() - 24 * 60 * 60 * 1000);

  const { user } = useAuth();
  // Equipped title state (persisted to localStorage / cloud)
  const [equippedTitle, setEquippedTitle] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      return localStorage.getItem('equippedTitle') || 'newcomer';
    }
    return 'newcomer';
  });

  // Save equipped title to localStorage / cloud
  useEffect(() => {
    localStorage.setItem('equippedTitle', equippedTitle);
    saveSettings({ equippedTitle }, user?.id ?? null);
  }, [equippedTitle, user?.id]);

  // Track recently unlocked achievements (within last 24 hours)
  const recentlyUnlocked = useMemo(() => {
    return new Set(
      achievements
        .filter(a => a.isUnlocked && a.unlockedAt && new Date(a.unlockedAt).getTime() > recentCutoff)
        .map(a => a.id)
    );
  }, [achievements, recentCutoff]);

  const unlockedAchievements = getUnlockedAchievements();
  const lockedAchievements = getLockedAchievements();

  // Get unlocked titles based on achievements
  const unlockedTitles = useMemo(() => {
    const unlockedIds = new Set(unlockedAchievements.map(a => a.id));
    return UNLOCKABLE_TITLES.filter(t => unlockedIds.has(t.achievementId));
  }, [unlockedAchievements]);

  // Calculate next reward
  const nextReward = useMemo(() => {
    const currentXP = userStats.totalXPEarned;
    const nextAchievement = lockedAchievements
      .filter(a => {
        if (a.requirement.type === 'xp_earned') {
          return (a.requirement.value || 0) > currentXP;
        }
        return false;
      })
      .sort((a, b) => (a.requirement.value || 0) - (b.requirement.value || 0))[0];

    if (nextAchievement) {
      return {
        name: nextAchievement.name,
        xpNeeded: (nextAchievement.requirement.value || 0) - currentXP,
      };
    }

    // Fallback to next level
    return {
      name: `Level ${getTotalLevel() + 1}`,
      xpNeeded: getLevelProgress().xpToNextLevel,
    };
  }, [userStats.totalXPEarned, getLevelProgress, getTotalLevel, lockedAchievements]);

  const setIdByAchievementId = useMemo(() => {
    const map = new Map<string, AchievementSetId>();
    (Object.keys(ACHIEVEMENT_SETS) as AchievementSetId[]).forEach((sid) => {
      ACHIEVEMENT_SETS[sid].ids.forEach((id) => map.set(id, sid));
    });
    return map;
  }, []);

  // Filter achievements
  const filteredAchievements = achievements.filter(a => {
    const statusMatch = statusFilter === 'all' ||
      (statusFilter === 'unlocked' && a.isUnlocked) ||
      (statusFilter === 'locked' && !a.isUnlocked);
    const setMatch = setFilter === 'all' || setIdByAchievementId.get(a.id) === setFilter;
    return statusMatch && setMatch;
  });

  // Sort: unlocked first, then by XP reward (highest first), then by progress
  const sortedAchievements = [...filteredAchievements].sort((a, b) => {
    if (a.isUnlocked && !b.isUnlocked) return -1;
    if (!a.isUnlocked && b.isUnlocked) return 1;
    if (a.isUnlocked && b.isUnlocked) {
      return b.xpReward - a.xpReward;
    }
    return getAchievementProgress(b) - getAchievementProgress(a);
  });

  // Calculate XP stats

  // Get closest to unlock
  const closestToUnlock = lockedAchievements
    .map(a => ({ achievement: a, progress: getAchievementProgress(a) }))
    .filter(a => a.progress > 0 && a.progress < 100)
    .sort((a, b) => b.progress - a.progress)
    .slice(0, 3);

  const setStats = useMemo(() => {
    const unlocked = new Set(unlockedAchievements.map((a) => a.id));
    return (Object.keys(ACHIEVEMENT_SETS) as AchievementSetId[]).map((setId) => {
      const ids = ACHIEVEMENT_SETS[setId].ids;
      const total = ids.length;
      const done = ids.filter((id) => unlocked.has(id)).length;
      const percent = total === 0 ? 0 : Math.round((done / total) * 100);
      return { setId, total, done, percent, ...ACHIEVEMENT_SETS[setId] };
    });
  }, [unlockedAchievements]);

  const [activeTab, setActiveTab] = useState<'overview' | 'all' | 'quests'>('overview');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filtered = statusFilter !== 'all' || setFilter !== 'all';
  /** An active filter always stays in view, so a short list explains itself. */
  const filtersShown = filtersOpen || filtered;

  return (
  <>
    <div className="space-y-6">
      {/* Hero Banner - RPG Profile */}
      <HeroBanner
        unlocked={unlockedAchievements.length}
        total={achievements.length}
        title={getTitle()}
        equippedTitle={equippedTitle}
        unlockedTitles={unlockedTitles}
        onTitleChange={setEquippedTitle}
        nextReward={nextReward}
      />

      {/* Confetti Effect */}
      <Confetti active={showConfetti} />

      {/* Tab navigation */}
      <div className="flex items-center gap-2">
        <div className="segmented max-w-full overflow-x-auto" role="group" aria-label="Achievement view">
          {([
            { id: 'overview' as const, label: 'Overview' },
            { id: 'all' as const, label: 'All' },
            { id: 'quests' as const, label: 'Quests' },
          ]).map(({ id, label }) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              aria-pressed={activeTab === id}
              className={`shrink-0 px-4 text-sm ${activeTab === id ? 'bg-[var(--surface-inset)] text-[var(--ink)]' : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'}`}
            >
              {label}
            </button>
          ))}
        </div>
        {activeTab === 'all' && (
          <button
            type="button"
            onClick={() => setFiltersOpen(open => !open)}
            aria-label="Filter achievements"
            title="Filter"
            aria-expanded={filtersShown}
            disabled={filtered}
            className="grid h-12 w-12 shrink-0 place-content-center rounded-full bg-[var(--surface)] text-[var(--ink-muted)] transition-colors hover:text-[var(--ink)]"
          >
            <ListFilter size={20} aria-hidden="true" />
          </button>
        )}
      </div>

      {/* ── OVERVIEW TAB ──────────────────────────────── */}
      {activeTab === 'overview' && <>
        {/* Daily Challenges */}
        <DailyChallenges userStats={userStats} />

        {/* Active Missions */}
        {closestToUnlock.length > 0 && (
          <section className="panel p-6 md:p-8">
            <h2 className="mb-4 text-xl">Almost there</h2>
            <ul className="space-y-2">
              {closestToUnlock.map(({ achievement, progress }) => (
                <li key={achievement.id}>
                  <button type="button" onClick={() => setSelectedAchievement(achievement)} className="-mx-2 flex min-h-14 w-[calc(100%+1rem)] items-center gap-4 rounded-2xl px-2 text-left transition-colors hover:bg-[var(--surface-subtle)]">
                    <Ring value={progress / 100} size={40} stroke={6} className="h-10 w-10 shrink-0" />
                    <span className="min-w-0 flex-1 truncate font-semibold text-[var(--ink)]">{achievement.name}</span>
                    <span className="font-bold tabular-nums text-[var(--ink)]">{progress}%</span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}

        {/* Hall of Glory */}
        {unlockedAchievements.length > 0 && (
          <section className="panel p-6 md:p-8">
            <h2 className="mb-6 text-xl">Your best</h2>
            <div className="grid grid-cols-3 gap-4">
              {[...unlockedAchievements].sort((a, b) => b.xpReward - a.xpReward).slice(0, 3).map(achievement => {
                const Icon = getAchievementIcon(achievement);
                return (
                  <button type="button" key={achievement.id} className="rounded-2xl text-center" onClick={() => setSelectedAchievement(achievement)}>
                    <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[var(--fill)] text-[var(--fill-ink)]">
                      <Icon size={28} aria-hidden="true" />
                    </span>
                    <span className="mt-3 block text-sm font-semibold text-[var(--ink)]">{achievement.name}</span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

      </>}

      {/* ── QUESTS TAB ──────────────────────────────── */}
      {activeTab === 'quests' && <>
        <QuestLogRoadmap userStats={userStats} getTotalLevel={getTotalLevel} />
        {/* Guild Collections */}
        <div className="panel p-6 md:p-8">
          <h2 className="mb-4 text-xl">Collections</h2>
          <div className="flex gap-3 overflow-x-auto pb-1">
            {setStats.map((set) => {
              const SetIcon = set.icon;
              const isActive = setFilter === set.setId;
              return (
                <button key={set.setId} type="button" onClick={() => { setSetFilter(set.setId); setStatusFilter('all'); setActiveTab('all'); }} className={`min-w-52 rounded-2xl p-4 text-left transition-colors ${isActive ? 'bg-[var(--action-soft)]' : 'bg-[var(--surface-subtle)] hover:bg-[var(--surface-inset)]'}`}>
                  <div className="flex items-center gap-2 mb-2">
                    <SetIcon size={16} className={'text-[var(--ink-secondary)]'} />
                    <span className={`text-sm font-semibold text-[var(--ink)]`}>{set.label}</span>
                    <span className={`text-xs ml-auto font-bold text-[var(--ink-secondary)]`}>{set.done}/{set.total}</span>
                  </div>
                  <div className={`h-1.5 rounded-full overflow-hidden bg-[var(--surface-inset)]`}>
                    <div className="h-full bg-[var(--action)] transition-all duration-300 motion-reduce:transition-none" style={{ width: `${set.percent}%` }} />
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </>}

      {/* ── ALL ACHIEVEMENTS TAB ────────────────────── */}
      {activeTab === 'all' && <>
        {filtersShown && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="segmented max-w-full" role="group" aria-label="Show">
              {(['all', 'unlocked', 'locked'] as const).map((status) => (
                <button key={status} type="button" aria-pressed={statusFilter === status} onClick={() => setStatusFilter(status)} className={`px-4 text-sm capitalize ${statusFilter === status ? 'bg-[var(--surface-inset)] text-[var(--ink)]' : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'}`}>
                  {status}
                </button>
              ))}
            </div>
            {setFilter !== 'all' && (
              <button type="button" onClick={() => setSetFilter('all')} aria-label={`Stop showing only ${ACHIEVEMENT_SETS[setFilter].label}`} className="flex min-h-12 items-center gap-2 rounded-full bg-[var(--surface)] px-4 text-sm font-semibold text-[var(--ink)]">
                {ACHIEVEMENT_SETS[setFilter].label}
                <X size={16} aria-hidden="true" />
              </button>
            )}
            <span className="ml-auto text-sm text-[var(--ink-muted)]">{sortedAchievements.length} shown</span>
          </div>
        )}

        {/* Achievement Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
        {sortedAchievements.map((achievement) => {
          const isNew = recentlyUnlocked.has(achievement.id);
          const prediction = getProgressPrediction(achievement, userStats, userStats.totalXPEarned, getTotalLevel());
          return (
            <AchievementCard
              key={achievement.id}
              achievement={achievement}
              progress={getAchievementProgress(achievement)}
              isNew={isNew}
              prediction={prediction}
              onClick={() => {
                setSelectedAchievement(achievement);
                if (isNew && achievement.isUnlocked) {
                  setShowConfetti(true);
                  setTimeout(() => setShowConfetti(false), 2000);
                  const tier = getTier(achievement.xpReward);
                  if (tier === 'legendary') playSound('legendary');
                  else if (tier === 'platinum' || tier === 'gold') playSound('rare');
                  else playSound('unlock');
                }
              }}
            />
          );
        })}
      </div>
      {sortedAchievements.length === 0 && (
        <div className={`panel p-6 md:p-8`}>
          <h3 className={`text-lg font-bold mb-1 text-[var(--ink)]`}>No achievements match</h3>
          <p className={`text-sm text-[var(--ink-muted)]`}>Try adjusting filters.</p>
        </div>
      )}
      </>}

    </div>

    {/* Achievement Detail Modal */}
    {selectedAchievement && (
      <AchievementModal
        achievement={selectedAchievement}
        progress={getAchievementProgress(selectedAchievement)}
        objective={getQuestObjective(selectedAchievement, userStats, getTotalLevel)}
        lore={ACHIEVEMENT_LORE[selectedAchievement.id] || 'A mystery yet to be uncovered.'}
        onClose={() => setSelectedAchievement(null)}
      />
    )}
  </>
  );
}
