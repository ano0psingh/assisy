import { useState, useCallback, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import { Header } from './Header';
import { BottomNav } from './BottomNav';
import { GlobalSearch } from '../common/GlobalSearch';
import { FocusTimer } from '../common/FocusTimer';
import { LevelUpCelebration } from '../common/LevelUpCelebration';
import { QuickCaptureFAB } from '../common/QuickCaptureFAB';
import { OnboardingTour } from '../common/OnboardingTour';
import { RecurringXPEffect } from '../common/RecurringXPEffect';
import { FEATURES } from '../../lib/features';

interface LayoutProps {
  children: ReactNode;
}

export function Layout({ children }: LayoutProps) {
  const { pathname } = useLocation();
  const [focusTimerOpen, setFocusTimerOpen] = useState(false);

  const handleTimerToggle = useCallback(() => {
    setFocusTimerOpen(prev => !prev);
  }, []);

  return (
    <div className="relative isolate flex min-h-screen flex-col md:flex-row">
      {/* Today draws its own, brighter light. */}
      {pathname !== '/' && <div className="stage-light" aria-hidden="true" />}
      <Header onOpenFocusTimer={FEATURES.focusTimer ? handleTimerToggle : undefined} />
      <main className="min-w-0 flex-1 overflow-x-hidden px-4 pb-40 pt-4 md:px-8 md:pb-12 md:pt-8">
        <div className="mx-auto max-w-6xl">
          {children}
        </div>
      </main>

      <div className={`dock-fade md:hidden ${pathname === '/' ? 'dock-fade--tall' : ''}`} aria-hidden="true" />
      <QuickCaptureFAB />
      <BottomNav />
      <GlobalSearch />
      <LevelUpCelebration />
      {FEATURES.focusTimer && (
        <FocusTimer
          isOpen={focusTimerOpen}
          onClose={() => setFocusTimerOpen(false)}
          onReopen={() => setFocusTimerOpen(true)}
        />
      )}
      <OnboardingTour />
      <RecurringXPEffect />
    </div>
  );
}
