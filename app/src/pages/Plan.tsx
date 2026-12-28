import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Target, FolderKanban, Repeat2 } from 'lucide-react';
import { PageTabs, type PageTab } from '../components/ui/PageTabs';
import { Goals } from './Goals';
import { Projects } from './Projects';
import { Habits } from './Habits';

/**
 * Goals and Projects as one destination.
 *
 * They were separate top-level entries in a nav of ten, which is more choices
 * than the app has distinct activities. The underlying `/goals` and `/projects`
 * routes still work, so existing links and search results are unaffected.
 */
const TABS: PageTab[] = [
  { id: 'goals', label: 'Goals', icon: Target },
  { id: 'projects', label: 'Projects', icon: FolderKanban },
  { id: 'habits', label: 'Habits', icon: Repeat2 },
];

export function Plan() {
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedView = searchParams.get('view');
  const active = requestedView === 'projects' || requestedView === 'habits'
    ? requestedView
    : 'goals';

  // Kept in the URL so the browser's back button steps between tabs and a
  // specific tab can be linked to.
  const handleChange = useCallback(
    (id: string) => {
      const next = new URLSearchParams(searchParams);
      next.set('view', id);
      setSearchParams(next, { replace: true });
    },
    [searchParams, setSearchParams],
  );

  const activePanel = active === 'projects'
    ? <Projects />
    : active === 'habits'
      ? <Habits />
      : <Goals />;

  return (
    <div className="relative space-y-6">
      <header>
        <h1 className="page-title">Plan</h1>
        <p className="page-note">Goals, projects and the habits behind them</p>
      </header>
      <PageTabs tabs={TABS} active={active} onChange={handleChange} label="Plan views" />
      <section
        role="tabpanel"
        aria-label={`${TABS.find(tab => tab.id === active)?.label} plan`}
      >
        {activePanel}
      </section>
    </div>
  );
}
