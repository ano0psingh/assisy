import { lazy, Suspense, type ComponentType } from 'react';
import { BrowserRouter, Link, Navigate, Routes, Route, useLocation } from 'react-router-dom';
import { Layout } from './components/layout/Layout';
import { Dashboard } from './pages/Dashboard';
import { Skeleton } from './components/common/Skeleton';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { FEATURES } from './lib/features';

/**
 * Dashboard is the landing route, so it stays in the main bundle — loading it
 * on demand would add a round trip to the most common entry point. Every other
 * route is split out, which keeps pages like Achievements and Feed off the
 * critical path for someone opening the app to tick one thing off.
 */
const namedRoute = <T extends Record<string, unknown>>(
  loader: () => Promise<T>,
  exportName: keyof T,
) => lazy(() => loader().then(module => ({ default: module[exportName] as ComponentType })));

const Plan = namedRoute(() => import('./pages/Plan'), 'Plan');
const Progress = namedRoute(() => import('./pages/Progress'), 'Progress');

const Tasks = namedRoute(() => import('./pages/Tasks'), 'Tasks');
const Calendar = namedRoute(() => import('./pages/Calendar'), 'Calendar');
const Feed = namedRoute(() => import('./pages/Feed'), 'Feed');

function LegacyGroupedRedirect({
  pathname,
  view,
}: {
  pathname: '/plan' | '/progress';
  view: string;
}) {
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  params.set('view', view);
  return <Navigate replace to={{ pathname, search: params.toString() }} />;
}

function PageFallback() {
  return (
    <div className="space-y-4 animate-fade-in" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading page</span>
      <Skeleton className="h-8 w-40 rounded-xl" />
      <Skeleton className="h-24 w-full rounded-2xl" />
      <Skeleton className="h-24 w-full rounded-2xl" />
      <Skeleton className="h-24 w-full rounded-2xl" />
    </div>
  );
}

function NotFound() {
  const openSearch = () => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }));
  };

  return (
    <section className="border-y-2 border-[var(--ink)] bg-[var(--surface-raised)] px-5 py-10 sm:px-8">
      <p className="tabular-nums text-xs font-semibold uppercase tracking-[0.08em] text-[var(--danger)]">
        Route not found
      </p>
      <h1 className="mt-2 text-3xl font-bold tracking-[-0.025em] text-[var(--ink)]">
        We can’t find that page.
      </h1>
      <p className="mt-3 max-w-xl text-sm text-[var(--ink-secondary)]">
        The link may be outdated, but your tasks are still safe. Return to Today, open Tasks, or search your workspace.
      </p>
      <div className="mt-6 flex flex-wrap gap-2">
        <Link className="btn-primary inline-flex min-h-11 items-center px-4" to="/">Return to Today</Link>
        <Link className="inline-flex min-h-11 items-center border border-[var(--rule-strong)] px-4 text-sm font-semibold text-[var(--ink)] hover:bg-[var(--state-hover)]" to="/tasks">
          Open Tasks
        </Link>
        <button
          type="button"
          onClick={openSearch}
          className="inline-flex min-h-11 items-center px-4 text-sm font-semibold text-[var(--action)] hover:bg-[var(--action-soft)]"
        >
          Search workspace
        </button>
      </div>
    </section>
  );
}

/**
 * Keyed on the path so navigating away from a page that threw clears the error.
 * An error boundary holds its failed state until it is remounted, so without the
 * key a single bad page would keep showing the fallback everywhere.
 */
function RoutedPages() {
  const { pathname } = useLocation();
  return (
    <ErrorBoundary key={pathname} scope="This page">
      <Suspense fallback={<PageFallback />}>
        <Routes>
          <Route path="/" element={<Dashboard />} />
          <Route path="/tasks" element={<Tasks />} />
          <Route path="/tasks/inbox" element={<Tasks />} />

          <Route path="/plan" element={<Plan />} />
          <Route path="/progress" element={<Progress />} />

          <Route path="/goals" element={<LegacyGroupedRedirect pathname="/plan" view="goals" />} />
          <Route path="/habits" element={<LegacyGroupedRedirect pathname="/plan" view="habits" />} />
          <Route path="/projects" element={<LegacyGroupedRedirect pathname="/plan" view="projects" />} />
          <Route path="/achievements" element={<LegacyGroupedRedirect pathname="/progress" view="achievements" />} />
          <Route path="/stats" element={<LegacyGroupedRedirect pathname="/progress" view="stats" />} />
          <Route path="/review" element={<LegacyGroupedRedirect pathname="/progress" view="review" />} />
          <Route path="/calendar" element={<Calendar />} />
          <Route path="/feed" element={FEATURES.feed ? <Feed /> : <Navigate replace to="/" />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </ErrorBoundary>
  );
}

function App() {
  return (
    <BrowserRouter>
      <Layout>
        {/* Inside Layout so the header and nav survive a page-level failure and
            stay put while a route arrives. */}
        <RoutedPages />
      </Layout>
    </BrowserRouter>
  );
}

export default App;
