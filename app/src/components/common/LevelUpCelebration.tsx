import { useEffect, useState, useCallback, useRef } from 'react';
import { X } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useGoalContext, type LevelUpEvent } from '../../context/GoalContext';
import { useGamification, type GlobalLevelUpEvent } from '../../context/GamificationContext';
import { LevelRing } from '../goals/LevelRing';
import { hapticHeavy, hapticLight } from '../../lib/haptics';

const CONFETTI_COLORS = ['var(--fill)', 'var(--ink)', 'var(--action)'];

function ConfettiParticle({ index }: { index: number }) {
  const size = 7 + (index % 5);
  return (
    <div
      className="confetti-particle absolute rounded-full motion-reduce:hidden"
      style={{
        left: `${10 + ((index * 37) % 80)}%`,
        top: '-5%',
        width: size,
        height: size * 2.2,
        backgroundColor: CONFETTI_COLORS[index % CONFETTI_COLORS.length],
        animationDelay: `${(index % 9) * 0.09}s`,
        animationDuration: `${1.5 + (index % 7) * 0.2}s`,
      }}
    />
  );
}

type CelebrationData = {
  kind: 'goal';
  event: LevelUpEvent;
} | {
  kind: 'global';
  event: GlobalLevelUpEvent;
};

export function LevelUpCelebration() {
  const { levelUpEvent, clearLevelUp } = useGoalContext();
  const { globalLevelUp, clearGlobalLevelUp } = useGamification();
  const location = useLocation();
  const navigate = useNavigate();
  const isProgressRoute = location.pathname === '/progress';
  const [visible, setVisible] = useState(false);
  const [data, setData] = useState<CelebrationData | null>(null);
  const queue = useRef<CelebrationData[]>([]);

  const showNext = useCallback(() => {
    if (queue.current.length > 0) {
      const next = queue.current.shift()!;
      setData(next);
      setVisible(true);
      if (window.location.pathname === '/progress') hapticHeavy();
      else hapticLight();
    }
  }, []);

  useEffect(() => {
    if (levelUpEvent) {
      queue.current.push({ kind: 'goal', event: levelUpEvent });
      if (!visible) showNext();
    }
  }, [levelUpEvent, visible, showNext]);

  useEffect(() => {
    if (globalLevelUp) {
      queue.current.push({ kind: 'global', event: globalLevelUp });
      if (!visible) showNext();
    }
  }, [globalLevelUp, visible, showNext]);

  const handleDismiss = useCallback(() => {
    setVisible(false);
    setTimeout(() => {
      if (data?.kind === 'goal') clearLevelUp();
      if (data?.kind === 'global') clearGlobalLevelUp();
      setData(null);
      showNext();
    }, 400);
  }, [data, clearLevelUp, clearGlobalLevelUp, showNext]);

  useEffect(() => {
    if (!visible) return;
    const timer = setTimeout(handleDismiss, 6000);
    return () => clearTimeout(timer);
  }, [visible, handleDismiss]);

  if (!data) return null;

  const { newLevel, totalXP } = data.event;
  const subtitle = data.kind === 'goal' ? data.event.goalTitle : data.event.title;

  if (!isProgressRoute) {
    return (
      <aside
        role="status"
        aria-live="polite"
        className={`fixed bottom-[calc(10rem+env(safe-area-inset-bottom))] left-4 right-4 md:bottom-8 md:right-8 z-[100] ml-auto flex max-w-sm items-center gap-4 rounded-[2rem] bg-[var(--surface-raised)] p-4 text-[var(--ink)] shadow-[var(--shadow-elevated)] transition-[transform,opacity] duration-300 motion-reduce:transition-none ${
          visible ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-2 opacity-0'
        }`}
      >
        <LevelRing level={newLevel} value={1} size="sm" />
        <button
          type="button"
          onClick={() => {
            handleDismiss();
            navigate('/progress?view=achievements');
          }}
          className="min-w-0 flex-1 text-left"
        >
          <span className="block font-bold">Level {newLevel} unlocked</span>
          <span className="block truncate text-sm text-[var(--ink-muted)]">{subtitle}</span>
        </button>
        <button
          type="button"
          aria-label="Dismiss level notification"
          onClick={handleDismiss}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--state-hover)]"
        >
          <X size={18} aria-hidden="true" />
        </button>
      </aside>
    );
  }

  return (
    <div
      className={`fixed inset-0 z-[100] flex items-center justify-center p-4 transition-opacity duration-300 motion-reduce:transition-none ${
        visible ? 'opacity-100' : 'pointer-events-none opacity-0'
      }`}
      onClick={handleDismiss}
    >
      <div className="absolute inset-0 bg-black/75" />
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {Array.from({ length: 40 }, (_, index) => <ConfettiParticle key={index} index={index} />)}
      </div>

      <div
        role="status"
        className="levelup-card relative w-full max-w-sm rounded-[2.5rem] bg-[var(--surface-raised)] px-6 pb-8 pt-12 text-center text-[var(--ink)] shadow-[var(--shadow-elevated)]"
        onClick={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          aria-label="Dismiss"
          onClick={handleDismiss}
          className="absolute right-3 top-3 flex h-12 w-12 items-center justify-center rounded-full text-[var(--ink-muted)] hover:bg-[var(--state-hover)]"
        >
          <X size={20} aria-hidden="true" />
        </button>
        <div className="flex justify-center"><LevelRing level={newLevel} value={1} size="lg" /></div>
        <h2 className="mt-6 text-3xl">You levelled up</h2>
        <p className="mt-2 text-[var(--ink-muted)]">{subtitle} · {totalXP.toLocaleString()} XP</p>
      </div>
    </div>
  );
}
