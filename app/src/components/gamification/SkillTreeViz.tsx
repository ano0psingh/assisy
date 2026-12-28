import { Ring } from '../ui/Ring';
import { useMemo } from 'react';
import { ChevronDown } from 'lucide-react';
import { useGamification } from '../../context/GamificationContext';
import type { SkillTree } from '../../types';
import { LevelRing } from '../goals/LevelRing';

const XP_PER_LEVEL = 100;

const HOW_XP_WORKS = [
  ['Productivity', 'Finish tasks and plan your day'],
  ['Financial', 'Finish tasks in the Financial category'],
  ['Health', 'Log exercise and wellness habits'],
  ['Learning', 'Log reading and learning habits'],
  ['Streaks', '3 days earns 1.1x, 7 days 1.25x, 14 days 1.5x and 30 days 2x'],
];

function Skill({ skill }: { skill: SkillTree }) {
  const xp = skill.currentXP % XP_PER_LEVEL;
  return (
    <li className="flex items-center gap-4 p-6 md:flex-col md:items-start">
      <LevelRing level={skill.level} value={xp / XP_PER_LEVEL} size="sm" />
      <div>
        <h3 className="font-bold leading-snug">{skill.name}</h3>
        <p className="mt-1 text-sm tabular-nums text-[var(--ink-muted)]">
          <span>{Math.round((xp / XP_PER_LEVEL) * 100)}%</span> to level {skill.level + 1}
        </p>
      </div>
    </li>
  );
}

/** Overall level as a poster, then each skill. */
export function SkillTreeViz() {
  const { skillTrees, getTotalLevel, getLevelProgress, getTitle, getStreakMultiplier } = useGamification();
  const progress = getLevelProgress();
  const multiplier = getStreakMultiplier();
  const skills = useMemo(() => [...skillTrees].sort((a, b) => b.currentXP - a.currentXP), [skillTrees]);

  return (
    <div className="space-y-6">
      <section className="poster flex items-center justify-between gap-6 p-6 md:p-10">
        <div className="min-w-0">
          <h2 className="big-number text-6xl sm:text-8xl">Level {getTotalLevel()}</h2>
          <p className="mt-4 text-lg font-bold">{getTitle()}</p>
          <p className="mt-1 font-medium tabular-nums">
            {progress.xpToNextLevel} XP to level {getTotalLevel() + 1}
            {multiplier > 1 && `, ${multiplier}x streak bonus`}
          </p>
        </div>
        <Ring value={progress.percent / 100} size={100} stroke={14} className="w-24 shrink-0 md:w-48" />
      </section>

      <ul className="panel grid md:grid-cols-5">
        {skills.map((skill) => <Skill key={skill.id} skill={skill} />)}
      </ul>

      <details className="panel group">
        <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between px-6 font-bold">
          How XP works
          <ChevronDown size={20} className="text-[var(--ink-muted)] transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <dl className="space-y-3 px-6 pb-6 text-[var(--ink-secondary)]">
          {HOW_XP_WORKS.map(([term, text]) => (
            <div key={term} className="sm:flex sm:gap-4">
              <dt className="w-28 shrink-0 font-bold text-[var(--ink)]">{term}</dt>
              <dd>{text}</dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  );
}
