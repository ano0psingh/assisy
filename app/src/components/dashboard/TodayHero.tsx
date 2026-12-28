import { useEffect, useRef, useState, type MouseEvent, type PointerEvent } from 'react';
import { MoreHorizontal } from 'lucide-react';
import { hapticLight, hapticSuccess } from '../../lib/haptics';
import { Ring } from '../ui/Ring';

export interface HeroTask {
  id: string;
  title: string;
  /** Plain facts shown on one line, such as the time and length. */
  details: string[];
  lateLabel?: string;
  onComplete: () => void;
  onEdit: () => void;
  onTomorrow: () => void;
  /** Less common actions, kept behind the menu. */
  actions: { label: string; onSelect: () => void }[];
}

interface TodayHeroProps {
  task?: HeroTask;
  done: number;
  total: number;
  onAdd: () => void;
  onPlan: () => void;
}

const SWIPE_DISTANCE = 110;
const EASE_OUT = 'cubic-bezier(0.16, 1, 0.3, 1)';

const prefersCalm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Long titles, and titles with a long word, step down so they always fit. */
function titleSize(title: string): 'short' | 'medium' | 'long' {
  const longestWord = Math.max(...title.split(/\s+/).map((word) => word.length));
  if (title.length > 52 || longestWord > 15) return 'long';
  return title.length > 27 || longestWord > 9 ? 'medium' : 'short';
}

/** Throws small pieces out of the ring. Closing the ring throws more, further. */
function burst(dial: HTMLElement, closed: boolean) {
  if (prefersCalm()) return;
  const reach = dial.offsetWidth * (closed ? 1.5 : 0.85);
  const colours = ['var(--fill-ink)', '#ffffff', 'var(--fill-deep)'];
  const count = closed ? 34 : 14;
  for (let i = 0; i < count; i += 1) {
    const bit = document.createElement('span');
    const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
    const distance = reach * (0.65 + Math.random() * 0.45);
    const x = Math.cos(angle) * distance;
    const y = Math.sin(angle) * distance;
    bit.className = 'burst-bit';
    bit.style.width = `${6 + Math.random() * 6}px`;
    bit.style.height = `${14 + Math.random() * 12}px`;
    bit.style.background = colours[i % colours.length];
    dial.append(bit);
    const turn = (angle * 180) / Math.PI + 90;
    bit.animate(
      [
        { transform: `translate(-50%, -50%) rotate(${turn}deg) scale(0.4)`, opacity: 1 },
        { transform: `translate(calc(-50% + ${x}px), calc(-50% + ${y}px)) rotate(${turn}deg) scale(1)`, opacity: 1, offset: 0.7 },
        { transform: `translate(calc(-50% + ${x * 1.08}px), calc(-50% + ${y * 1.08 + 14}px)) rotate(${turn + 50}deg) scale(0)`, opacity: 0 },
      ],
      { duration: closed ? 1100 : 700, easing: EASE_OUT },
    ).onfinish = () => bit.remove();
  }
}

export function TodayHero({ task, done, total, onAdd, onPlan }: TodayHeroProps) {
  const cardRef = useRef<HTMLElement>(null);
  const dialRef = useRef<HTMLDivElement>(null);
  const doneHintRef = useRef<HTMLSpanElement>(null);
  const laterHintRef = useRef<HTMLSpanElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const drag = useRef({ active: false, moving: false, x: 0, y: 0, dx: 0 });
  const swallowClick = useRef(false);
  const previousDone = useRef(done);
  const [menuOpen, setMenuOpen] = useState(false);

  const remaining = total - done;
  const finished = !task && done > 0;

  useEffect(() => {
    if (done > previousDone.current && dialRef.current) {
      burst(dialRef.current, remaining === 0);
      if (remaining === 0) hapticSuccess();
    }
    previousDone.current = done;
  }, [done, remaining]);

  useEffect(() => {
    if (!menuOpen) return;
    const closeOutside = (event: globalThis.PointerEvent) => {
      if (!menuRef.current?.contains(event.target as Node)) setMenuOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      setMenuOpen(false);
      menuRef.current?.querySelector('button')?.focus();
    };
    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [menuOpen]);

  const showDrag = (dx: number) => {
    const card = cardRef.current;
    if (!card) return;
    card.style.transform = dx ? `translateX(${dx}px) rotate(${dx / 45}deg)` : '';
    const strength = Math.min(1, Math.abs(dx) / SWIPE_DISTANCE);
    if (doneHintRef.current) doneHintRef.current.style.opacity = dx > 0 ? String(strength) : '0';
    if (laterHintRef.current) laterHintRef.current.style.opacity = dx < 0 ? String(strength) : '0';
  };

  const handlePointerDown = (event: PointerEvent) => {
    if (!task || menuOpen || event.button !== 0) return;
    swallowClick.current = false;
    drag.current = { active: true, moving: false, x: event.clientX, y: event.clientY, dx: 0 };
  };

  const handlePointerMove = (event: PointerEvent) => {
    const state = drag.current;
    if (!state.active) return;
    const dx = event.clientX - state.x;
    if (!state.moving) {
      if (Math.abs(dx) < 10) return;
      if (Math.abs(event.clientY - state.y) > Math.abs(dx)) {
        state.active = false;
        return;
      }
      state.moving = true;
      cardRef.current?.setPointerCapture(event.pointerId);
    }
    state.dx = dx;
    showDrag(dx);
  };

  const handlePointerEnd = (cancelled: boolean) => {
    const { moving, dx } = drag.current;
    drag.current.active = false;
    drag.current.moving = false;
    if (!moving) return;
    swallowClick.current = true;

    const card = cardRef.current;
    const accepted = !cancelled && task && Math.abs(dx) >= SWIPE_DISTANCE;
    const from = card?.style.transform ?? '';
    const act = () => {
      showDrag(0);
      if (accepted) (dx > 0 ? task.onComplete : task.onTomorrow)();
    };
    if (!card || prefersCalm()) {
      act();
      return;
    }
    if (!accepted) {
      act();
      card.animate([{ transform: from }, { transform: 'none' }], { duration: 420, easing: EASE_OUT });
      return;
    }
    hapticLight();
    const out = Math.sign(dx) * window.innerWidth;
    card.animate(
      [{ transform: from }, { transform: `translateX(${out}px) rotate(${Math.sign(dx) * 16}deg)` }],
      { duration: 240, easing: 'cubic-bezier(0.4, 0, 1, 1)' },
    ).onfinish = () => {
      act();
      card.animate(
        [{ transform: 'translateY(28px) scale(0.95)' }, { transform: 'none' }],
        { duration: 460, easing: EASE_OUT },
      );
    };
  };

  /** A drag that ends over a button must not also press it. */
  const handleClickCapture = (event: MouseEvent) => {
    if (!swallowClick.current) return;
    swallowClick.current = false;
    event.preventDefault();
    event.stopPropagation();
  };

  const title = task?.title ?? (finished ? 'All done. Go touch grass.' : 'What’s the plan?');

  return (
    <section className="deck" aria-label="Next task">
      <div className="deck-under deck-under--2" data-tucked={remaining < 3} aria-hidden="true" />
      <div className="deck-under deck-under--1" data-tucked={remaining < 2} aria-hidden="true" />
      <article
        ref={cardRef}
        className={`hero ${task ? 'select-none' : ''}`}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={() => handlePointerEnd(false)}
        onPointerCancel={() => handlePointerEnd(true)}
        onClickCapture={handleClickCapture}
      >
        <div className="hero-copy">
          <div key={task?.id ?? 'none'} className="hero-slot">
            <p className="hero-meta tabular-nums">
              {task ? (
                <>
                  {task.lateLabel && (
                    <span className="mr-2 inline-block rounded-full bg-[var(--fill-ink)] px-3 py-1 text-white">{task.lateLabel}</span>
                  )}
                  {task.details.join(' · ')}
                </>
              ) : finished ? `${done} ${done === 1 ? 'task' : 'tasks'} finished` : 'Nothing lined up yet'}
            </p>
            {task ? (
              <h2 className="hero-title" data-size={titleSize(title)}>
                <button type="button" onClick={task.onEdit} aria-label={`Edit "${title}"`} className="text-left">
                  {title}
                </button>
              </h2>
            ) : (
              <h2 className="hero-title" data-size={titleSize(title)}>{title}</h2>
            )}
          </div>

          <div className="flex items-center gap-2 md:gap-2">
            {task ? (
              <>
                <button type="button" onClick={task.onComplete} className="hero-action hero-action--main flex-1 md:flex-none">
                  Complete
                </button>
                <button type="button" onClick={task.onTomorrow} className="hero-action hero-action--soft">
                  Tomorrow
                </button>
                {/* Tapping the title already edits. */}
                {task.actions.length > 0 && <div ref={menuRef} className="relative shrink-0">
                  <button
                    type="button"
                    onClick={() => setMenuOpen((open) => !open)}
                    aria-label={`More actions for "${title}"`}
                    aria-expanded={menuOpen}
                    className="flex h-12 w-12 items-center justify-center rounded-full hover:bg-[var(--fill-light)]"
                  >
                    <MoreHorizontal size={24} aria-hidden="true" />
                  </button>
                  {menuOpen && (
                    <div className="absolute right-0 top-full z-30 mt-2 w-52 rounded-[var(--radius-lg)] bg-[var(--surface-raised)] p-2 text-[var(--ink)] shadow-[var(--shadow-elevated)] md:left-0 md:right-auto">
                      {[{ label: 'Edit', onSelect: task.onEdit }, ...task.actions].map((action) => (
                        <button
                          key={action.label}
                          type="button"
                          onClick={() => {
                            setMenuOpen(false);
                            action.onSelect();
                          }}
                          className="flex min-h-12 w-full items-center rounded-[var(--radius-md)] px-3 text-left font-semibold hover:bg-[var(--state-hover)]"
                        >
                          {action.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>}
              </>
            ) : (
              <>
                <button type="button" onClick={finished ? onPlan : onAdd} className="hero-action hero-action--main">
                  {finished ? 'Pick something else' : 'Add a task'}
                </button>
                {!finished && (
                  <button type="button" onClick={onPlan} className="hero-action hero-action--soft">Choose tasks</button>
                )}
              </>
            )}
          </div>
        </div>

        <div ref={dialRef} className="hero-dial">
          <Ring value={total ? done / total : 0} size={270} stroke={36} className="h-full w-full" />
          <p className="hero-dial-text">
            <span className="hero-count">{done}</span>
            <span className="hero-of">{total ? `of ${total} done` : 'tasks'}</span>
          </p>
        </div>

        <span ref={doneHintRef} className="hero-hint left-6" style={{ opacity: 0 }} aria-hidden="true">Done</span>
        <span ref={laterHintRef} className="hero-hint right-6" style={{ opacity: 0 }} aria-hidden="true">Tomorrow</span>
      </article>
    </section>
  );
}
