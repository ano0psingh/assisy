import { expect, test, type Locator, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

const TASKS_KEY = 'life-rpg-tasks';
const GOALS_KEY = 'life-rpg-goals';
const HABITS_KEY = 'life-rpg-habits';
const PROJECTS_KEY = 'assisy_projects';
const SUBPROJECTS_KEY = 'assisy_subprojects';
const PROJECT_TASKS_KEY = 'assisy_project_tasks';
const fixedDate = '2026-09-06T10:00:00.000Z';
const seededSkillTrees = [
  { id: 'health', name: 'Health & Fitness', icon: '🏃', description: 'Health', currentXP: 17, level: 1, color: '#10B981' },
  { id: 'learning', name: 'Learning & Growth', icon: '📚', description: 'Learning', currentXP: 34, level: 1, color: '#3B82F6' },
  { id: 'financial', name: 'Financial', icon: '💰', description: 'Financial', currentXP: 51, level: 1, color: '#F59E0B' },
  { id: 'productivity', name: 'Productivity', icon: '🎯', description: 'Productivity', currentXP: 68, level: 1, color: '#8B5CF6' },
  { id: 'mindfulness', name: 'Mindfulness', icon: '🧘', description: 'Mindfulness', currentXP: 85, level: 1, color: '#EC4899' },
];

const seededTask = {
  id: 'task-inbox',
  title: 'Inbox quality task',
  description: 'Browser quality fixture',
  category: 'Personal',
  priority: 'High',
  effort: 'Low',
  status: 'Pending',
  goalId: 'goal-quality',
  isRecurring: false,
  createdAt: fixedDate,
  xpValue: 15,
  inbox: true,
  updatedAt: fixedDate,
};

const goalTask = {
  ...seededTask,
  id: 'task-goal',
  title: 'Goal linked task',
  inbox: false,
  goalId: 'goal-quality',
};

const seededGoal = {
  id: 'goal-quality',
  title: 'Quality goal',
  description: 'Exercise the goal workflow',
  category: 'Personal',
  status: 'Active',
  linkedTaskIds: ['task-goal'],
  progress: 0,
  createdAt: fixedDate,
  level: 1,
  totalXP: 0,
  currentLevelXP: 0,
  xpToNextLevel: 100,
  milestones: [],
  theme: 'forest',
  priority: 'High',
  healthCheckIns: [],
  updatedAt: fixedDate,
};

const seededHabit = {
  id: 'habit-quality',
  name: 'Quality habit',
  trackingType: 'boolean',
  category: 'Health',
  streakCount: 0,
  xpPerUnit: 5,
};

const seededProject = {
  id: 'project-quality',
  title: 'Quality project',
  description: 'Browser quality fixture',
  status: 'Active',
  color: '#8B5CF6',
  tags: [],
  subProjectIds: [],
  createdAt: fixedDate,
  updatedAt: fixedDate,
};

async function seed(
  page: Page,
  theme: 'light' | 'dark' = 'light',
  onboardingComplete = true,
) {
  await page.addInitScript((fixtures) => {
    localStorage.clear();
    localStorage.setItem(fixtures.tasksKey, JSON.stringify(fixtures.tasks));
    localStorage.setItem(fixtures.goalsKey, JSON.stringify(fixtures.goals));
    localStorage.setItem(fixtures.habitsKey, JSON.stringify(fixtures.habits));
    localStorage.setItem(fixtures.projectsKey, JSON.stringify(fixtures.projects));
    localStorage.setItem(fixtures.subprojectsKey, '[]');
    localStorage.setItem(fixtures.projectTasksKey, '[]');
    localStorage.setItem('life-rpg-habit-logs', '{}');
    localStorage.setItem('life-rpg-daily-logs', '[]');
    localStorage.setItem('assisy_skill_trees', JSON.stringify(fixtures.skillTrees));
    localStorage.setItem('life-rpg-theme', fixtures.selectedTheme);
    if (fixtures.onboardingComplete) localStorage.setItem('assisy_onboarding_done', 'true');
    const now = new Date();
    const localToday = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    localStorage.setItem('planYourDay_lastSeen', localToday);
    localStorage.setItem('assisy_gesture_hint_task_swipe', 'true');
  }, {
    tasksKey: TASKS_KEY,
    goalsKey: GOALS_KEY,
    habitsKey: HABITS_KEY,
    projectsKey: PROJECTS_KEY,
    subprojectsKey: SUBPROJECTS_KEY,
    projectTasksKey: PROJECT_TASKS_KEY,
    tasks: [seededTask, goalTask],
    goals: [seededGoal],
    habits: [seededHabit],
    projects: [seededProject],
    skillTrees: seededSkillTrees,
    selectedTheme: theme,
    onboardingComplete,
  });
}

async function expectFocusInside(dialog: Locator) {
  await expect.poll(() => dialog.evaluate(
    node => node === document.activeElement || node.contains(document.activeElement),
  )).toBe(true);
}

test.beforeEach(async ({ page }) => {
  await page.route('**/*.supabase.co/**', route => route.abort());
  await page.route('**/api/**', route => route.abort());
});

test('@a11y five hubs and every Plan/Progress tab pass serious WCAG checks in light and dark', async ({ page, isMobile }) => {
  test.skip(isMobile, 'Desktop covers both color themes without duplicating every axe scan');
  test.setTimeout(90_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });

  const routes = [
    '/',
    '/tasks',
    '/calendar',
    '/plan?view=goals',
    '/plan?view=projects',
    '/plan?view=habits',
    '/progress?view=review',
    '/progress?view=stats',
    '/progress?view=achievements',
  ];

  for (const theme of ['light', 'dark'] as const) {
    await seed(page, theme);
    for (const path of routes) {
      await page.goto(path);
      await expect(page.locator('main').first()).toBeVisible();
      if (path.includes('view=stats')) {
        await expect(page.getByText('68%', { exact: true })).toBeVisible();
      }
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
        .analyze();
      const blocking = results.violations.filter(
        violation => violation.impact === 'serious' || violation.impact === 'critical',
      );
      expect(
        blocking,
        `${theme} ${path}: ${blocking.map(violation => `${violation.id}: ${violation.help}`).join(', ')}`,
      ).toEqual([]);
    }
  }
});

test('@a11y first-run onboarding contains focus and supports Escape and Skip', async ({ page }) => {
  // Axe reads blended colours while the dialog is still fading in.
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seed(page, 'light', false);
  await page.goto('/');

  let dialog = page.getByRole('dialog', { name: /complete a task|swipe tasks/i });
  await expect(dialog).toBeVisible();
  await expectFocusInside(dialog);

  const focusable = dialog.locator('button:not([disabled]), [tabindex]:not([tabindex="-1"])').filter({ visible: true });
  await focusable.last().focus();
  await page.keyboard.press('Tab');
  await expectFocusInside(dialog);
  await focusable.first().focus();
  await page.keyboard.press('Shift+Tab');
  await expectFocusInside(dialog);

  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'])
    .analyze();
  expect(results.violations.filter(
    violation => violation.impact === 'serious' || violation.impact === 'critical',
  )).toEqual([]);

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('assisy_onboarding_done'))).toBe('true');

  await page.evaluate(() => localStorage.removeItem('assisy_onboarding_done'));
  await page.reload();
  dialog = page.getByRole('dialog', { name: /complete a task|swipe tasks/i });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Skip tour' }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => page.evaluate(() => localStorage.getItem('assisy_onboarding_done'))).toBe('true');
});

test('morning briefing is requested, safe, cached, regenerated, and recoverable', async ({ page }) => {
  await seed(page);
  await page.unroute('**/api/**');
  let calls = 0;
  let releaseFirstResponse!: () => void;
  const firstResponseGate = new Promise<void>(resolve => {
    releaseFirstResponse = resolve;
  });
  await page.route('**/api/ai', async route => {
    calls += 1;
    if (calls === 1) await firstResponseGate;
    if (calls === 3) {
      await route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'Unavailable' }) });
      return;
    }
    const text = calls === 1
      ? '- **First action:** protect 09:00.\n- <img src=x onerror="window.__briefingXss=true"> Review the deadline.'
      : calls === 2
        ? '- **Regenerated action:** start with the overdue item.'
        : '- **Recovered action:** resume the top assignment.';
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ text }) });
  });

  await page.goto('/');
  await page.getByRole('button', { name: /Morning briefing/ }).click();
  let dialog = page.getByRole('dialog', { name: 'Morning briefing' });
  await expect(dialog.getByRole('status')).toContainText('Preparing your briefing');
  releaseFirstResponse();
  await expect(dialog.getByText('First action:', { exact: true })).toBeVisible();
  await expect(dialog.locator('img')).toHaveCount(0);
  expect(await page.evaluate(() => (window as Window & { __briefingXss?: boolean }).__briefingXss)).toBeUndefined();
  await expect.poll(() => calls).toBe(1);
  await expect.poll(() => page.evaluate(() => (
    Object.entries(localStorage).find(([key]) => key.startsWith('assisy_morning_briefing_'))?.[1]
  ))).toContain('First action');

  const box = await dialog.boundingBox();
  const viewport = page.viewportSize();
  expect(box).not.toBeNull();
  expect(viewport).not.toBeNull();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.x + box!.width).toBeLessThanOrEqual(viewport!.width + 1);

  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /Morning briefing/ }).click();
  dialog = page.getByRole('dialog', { name: 'Morning briefing' });
  await expect(dialog.getByText('First action:', { exact: true })).toBeVisible();
  expect(calls).toBe(1);

  await dialog.getByRole('button', { name: 'Regenerate' }).click();
  await expect(dialog.getByText('Regenerated action:', { exact: true })).toBeVisible();
  expect(calls).toBe(2);

  await dialog.getByRole('button', { name: 'Regenerate' }).click();
  await expect(dialog.getByRole('alert')).toContainText('unavailable right now');
  await dialog.getByRole('button', { name: 'Try again' }).click();
  await expect(dialog.getByText('Recovered action:', { exact: true })).toBeVisible();
  expect(calls).toBe(4);
});

test('unknown routes keep the shell and offer direct recovery', async ({ page }) => {
  await seed(page);
  await page.goto('/lost-assignment');

  await expect(page.getByRole('navigation', { name: 'Primary' }).filter({ visible: true })).toHaveCount(1);
  await expect(page.getByRole('heading', { name: 'We can’t find that page.' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Return to Today' })).toHaveAttribute('href', '/');
  await expect(page.getByRole('link', { name: 'Open Tasks' })).toHaveAttribute('href', '/tasks');
  await page.getByRole('button', { name: 'Search workspace' }).click();
  await expect(page.getByRole('dialog', { name: 'Search' })).toBeVisible();
});

test('desktop and mobile primary navigation exposes exactly the five hubs', async ({ page }) => {
  await seed(page);
  await page.goto('/');

  const primary = page.getByRole('navigation', { name: 'Primary' }).filter({ visible: true });
  await expect(primary).toHaveCount(1);
  await expect(primary.getByText(/^(Today|Tasks|Calendar|Plan|Progress)$/)).toHaveText([
    'Today',
    'Tasks',
    'Calendar',
    'Plan',
    'Progress',
  ]);

  const destinations = [
    ['Today', '/'],
    ['Tasks', '/tasks'],
    ['Calendar', '/calendar'],
    ['Plan', '/plan'],
    ['Progress', '/progress'],
  ] as const;
  for (const [label, path] of destinations) {
    await expect(primary.getByRole('link', { name: label, exact: true })).toHaveAttribute('href', path);
  }
});

test('legacy grouped routes redirect to canonical tabs and preserve focus requests', async ({ page }) => {
  await seed(page);

  const focusedPlanRoutes = [
    { legacy: '/goals', view: 'goals', focus: seededGoal.id },
    { legacy: '/projects', view: 'projects', focus: seededProject.id },
    { legacy: '/habits', view: 'habits', focus: seededHabit.id },
  ];
  for (const route of focusedPlanRoutes) {
    await page.goto(`${route.legacy}?focus=${route.focus}&source=quality`);
    const target = page.locator(`[data-focus-id="${route.focus}"]`).first();
    await expect(target).toHaveClass(/focus-flash/);
    const url = new URL(page.url());
    expect(url.pathname).toBe('/plan');
    expect(url.searchParams.get('view')).toBe(route.view);
    expect(url.searchParams.get('source')).toBe('quality');
  }

  for (const route of [
    { legacy: '/review', view: 'review' },
    { legacy: '/stats', view: 'stats' },
    { legacy: '/achievements', view: 'achievements' },
  ]) {
    await page.goto(`${route.legacy}?focus=progress-quality&source=quality`);
    await expect.poll(() => new URL(page.url()).pathname).toBe('/progress');
    const url = new URL(page.url());
    expect(url.pathname).toBe('/progress');
    expect(url.searchParams.get('view')).toBe(route.view);
    expect(url.searchParams.get('focus')).toBe('progress-quality');
    expect(url.searchParams.get('source')).toBe('quality');
  }
});

test('Inbox badge leads to capture, clarify, schedule, and complete with current labels', async ({ page, isMobile }) => {
  await seed(page);
  await page.goto('/tasks');
  const title = `Captured ${isMobile ? 'mobile' : 'desktop'} assignment`;

  await page.getByRole('button', { name: isMobile ? 'Quick add a task' : 'Add', exact: true }).click();
  const capture = page.getByRole('dialog', { name: 'Quick capture task' });
  await capture.getByLabel('Task title').fill(title);
  await capture.getByRole('button', { name: 'Save to Inbox' }).click();

  const primary = page.getByRole('navigation', { name: 'Primary' }).filter({ visible: true });
  await primary.getByRole('link', { name: 'Tasks', exact: true }).click();
  await page.getByRole('tab', { name: 'Inbox' }).click();
  await expect(page).toHaveURL(/\/tasks\/inbox$/);
  await expect(page.getByRole('heading', { name: 'Inbox', exact: true })).toBeVisible();
  await expect(page.getByRole('tab', { name: 'Inbox' })).toHaveAttribute('aria-selected', 'true');

  await page.getByRole('button', { name: `Edit "${title}"` }).first().click();
  const clarify = page.getByRole('dialog', { name: 'Sort this task' });
  await clarify.getByLabel('Date', { exact: true }).fill('2030-01-02');
  await clarify.getByLabel('Time (optional)', { exact: true }).fill('09:30');
  await clarify.getByRole('button', { name: 'Add to calendar' }).click();

  await page.getByRole('tab', { name: 'Tasks', exact: true }).click();
  await expect(page).toHaveURL(/\/tasks$/);
  await page.getByRole('button', { name: `Mark "${title}" as done` }).click();
  await expect.poll(() => page.evaluate(({ key, taskTitle }) => {
    const tasks = JSON.parse(localStorage.getItem(key) ?? '[]') as Array<{
      title: string;
      status: string;
      inbox?: boolean;
      scheduledDate?: string;
      scheduledTime?: string;
    }>;
    return tasks.find(task => task.title === taskTitle);
  }, { key: TASKS_KEY, taskTitle: title })).toMatchObject({
    status: 'Completed',
    inbox: false,
    scheduledDate: '2030-01-02',
    scheduledTime: '09:30',
  });
});

test('Undo on Today restores a deleted or removed task exactly as it was', async ({ page }) => {
  await seed(page);
  const plannedTask = {
    ...goalTask,
    id: 'task-planned',
    title: 'Planned calendar work',
    durationMinutes: 45,
    scheduledTime: '09:30',
    scheduledReminderOffsets: [10],
  };
  await page.addInitScript(({ key, task }) => {
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    const lead = { ...task, id: 'task-first', title: 'First task', scheduledDate: today, scheduledTime: '08:00' };
    localStorage.setItem(key, JSON.stringify([lead, { ...task, scheduledDate: today }]));
  }, { key: TASKS_KEY, task: plannedTask });
  await page.goto('/');

  const stored = () => page.evaluate(({ key, id }) => (
    JSON.parse(localStorage.getItem(key) ?? '[]') as Array<Record<string, unknown>>
  ).find(task => task.id === id), { key: TASKS_KEY, id: plannedTask.id });
  const expected = {
    id: plannedTask.id,
    goalId: plannedTask.goalId,
    scheduledTime: '09:30',
    durationMinutes: 45,
    scheduledReminderOffsets: [10],
  };

  await page.getByRole('button', { name: `More actions for "${plannedTask.title}"` }).click();
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  await expect.poll(stored).toBeUndefined();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(stored).toMatchObject(expected);

  await page.getByRole('button', { name: `More actions for "${plannedTask.title}"` }).click();
  await page.getByRole('button', { name: 'Remove from Today', exact: true }).click();
  await expect.poll(async () => (await stored())?.scheduledTime).toBeUndefined();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect.poll(stored).toMatchObject(expected);
});

test('hidden features stay out of the way and keep their saved data', async ({ page }) => {
  await seed(page);
  const saved = {
    assisy_feed_articles: JSON.stringify([{
      id: 'article-1', title: 'Quality article', source_url: 'https://example.com', goalId: seededGoal.id,
      read: true, bookmarked: true, created_at: fixedDate,
    }]),
    assisy_metrics: JSON.stringify([{ id: 'metric-1', date: '2026-09-06', metricType: 'Weight', value: 70, unit: 'kg' }]),
    assisy_pomodoro_today: JSON.stringify({ completed: 2, totalMinutes: 50, date: '2026-09-06' }),
  };
  await page.addInitScript(entries => {
    for (const [key, value] of Object.entries(entries)) localStorage.setItem(key, value);
  }, saved);

  await page.goto('/feed');
  await expect(page).toHaveURL(url => url.pathname === '/');
  await page.goto('/feed.html');
  await expect(page).toHaveURL(url => url.pathname === '/');

  await expect(page.getByRole('button', { name: /Morning briefing/ })).toBeVisible();
  await page.getByRole('button', { name: 'Settings', exact: true }).click();
  const menu = page.getByRole('dialog', { name: 'Settings' });
  await expect(menu.getByText('Backup & restore')).toBeVisible();
  await expect(menu.getByText('Feed', { exact: true })).toHaveCount(0);
  await expect(menu.getByText('Focus timer')).toHaveCount(0);

  for (const [path, landmark, hidden] of [
    ['/plan?view=habits', 'Activity record', /Health signals|Habit coach/],
    ['/calendar', 'Calendar', /AI Schedule/],
    ['/progress?view=stats', 'Weekly metrics', /AI analysis/],
    ['/progress?view=review', 'AI Coach', /Weekly Challenges|Feed this week/],
  ] as const) {
    await page.goto(path);
    await expect(page.getByRole('heading', { name: landmark, exact: true })).toBeVisible();
    await expect(page.getByText(hidden)).toHaveCount(0);
  }

  expect(await page.evaluate(keys => Object.fromEntries(
    keys.map(key => [key, localStorage.getItem(key)]),
  ), Object.keys(saved))).toEqual(saved);
});

test('Plan and Progress tabs keep their active view in the URL', async ({ page }) => {
  await seed(page);

  for (const group of [
    { path: '/plan', label: 'Plan views', views: ['goals', 'projects', 'habits'] },
    { path: '/progress', label: 'Progress records', views: ['review', 'stats', 'achievements'] },
  ]) {
    await page.goto(`${group.path}?source=quality`);
    const tabs = page.getByRole('tablist', { name: group.label });
    for (const view of group.views) {
      const label = view[0].toUpperCase() + view.slice(1);
      await tabs.getByRole('tab', { name: label, exact: true }).click();
      await expect(tabs.getByRole('tab', { name: label, exact: true })).toHaveAttribute('aria-selected', 'true');
      const url = new URL(page.url());
      expect(url.pathname).toBe(group.path);
      expect(url.searchParams.get('view')).toBe(view);
      expect(url.searchParams.get('source')).toBe('quality');
    }
  }
});

test('Today adds a task, moves on when one is finished, and can undo it', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  const title = 'Water the balcony';
  const field = page.getByLabel('Add a task for today', { exact: true });
  await field.fill(title);
  await field.press('Enter');
  await expect(field).toHaveValue('');

  const next = page.getByRole('region', { name: 'Next task' });
  const rest = page.getByRole('region', { name: 'Still to do today' });
  await expect(next.getByText(goalTask.title, { exact: true })).toBeVisible();
  await expect(rest.getByText(title, { exact: true })).toBeVisible();

  await next.getByRole('button', { name: 'Complete', exact: true }).click();
  await expect(next.getByText(title, { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(next.getByText(goalTask.title, { exact: true })).toBeVisible();

  await next.getByRole('button', { name: 'Tomorrow', exact: true }).click();
  await expect(next.getByText(title, { exact: true })).toBeVisible();
  // It was created on an earlier day, and still has to leave Today.
  await expect(page.getByRole('main').getByText(goalTask.title, { exact: true }).filter({ visible: true })).toHaveCount(0);
  const tomorrow = await page.evaluate(() => {
    const day = new Date();
    day.setDate(day.getDate() + 1);
    return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
  });
  await expect.poll(() => page.evaluate(({ key, id }) => (
    JSON.parse(localStorage.getItem(key) ?? '[]') as { id: string; scheduledDate?: string }[]
  ).find(task => task.id === id)?.scheduledDate, { key: TASKS_KEY, id: goalTask.id })).toBe(tomorrow);
});

test('achievement rewards are paid exactly once', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  const before = seededSkillTrees.reduce((sum, skill) => sum + skill.currentXP, 0);
  await page.getByRole('region', { name: 'Next task' }).getByRole('button', { name: 'Complete', exact: true }).click();
  const xp = () => page.evaluate(() => {
    const read = <T,>(key: string) => JSON.parse(localStorage.getItem(key) ?? '[]') as T[];
    return {
      rewards: read<{ isUnlocked: boolean; xpReward: number }>('assisy_achievements')
        .filter(item => item.isUnlocked).reduce((sum, item) => sum + item.xpReward, 0),
      total: read<{ currentXP: number }>('assisy_skill_trees').reduce((sum, skill) => sum + skill.currentXP, 0),
    };
  });
  await expect.poll(async () => (await xp()).rewards).toBeGreaterThan(0);
  await page.waitForTimeout(1_500);
  const { rewards, total } = await xp();
  // Besides rewards, only the finished task itself and today's visit pay out.
  expect(total - before - rewards).toBeGreaterThanOrEqual(0);
  expect(total - before - rewards).toBeLessThan(50);
});

test('the chosen colour applies straight away and is saved', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  await page.getByRole('button', { name: 'Settings', exact: true }).filter({ visible: true }).click();
  await page.locator('.accent-swatch[data-accent="pink"]').click();
  await expect(page.locator('html')).toHaveAttribute('data-accent', 'pink');
  await expect.poll(() => page.evaluate(() => localStorage.getItem('assisy_accent'))).toBe('pink');
});

test('modal focus is contained and restored for keyboard users', async ({ page, isMobile }) => {
  await seed(page);
  await page.goto('/tasks');
  const trigger = page.getByRole('button', { name: isMobile ? 'Quick add a task' : 'Add', exact: true });
  await trigger.focus();
  await page.keyboard.press('Enter');

  const dialog = page.getByRole('dialog', { name: 'Quick capture task' });
  await expect(dialog).toBeVisible();
  await expectFocusInside(dialog);

  const focusable = dialog.locator(
    'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
  ).filter({ visible: true });
  await focusable.last().focus();
  await page.keyboard.press('Tab');
  await expectFocusInside(dialog);
  await focusable.first().focus();
  await page.keyboard.press('Shift+Tab');
  await expectFocusInside(dialog);

  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
});

test('mobile Calendar day view schedules by tap without requiring drag', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'Mobile interaction gate');
  await seed(page);
  await page.goto('/calendar');

  await expect(page.getByRole('region', { name: 'Daily time schedule' })).toBeVisible();
  await expect(page.getByText('Tap a time row to add a Calendar block. Tap a task to change its schedule.')).toBeVisible();
  await page.getByText(/^Tasks to schedule \(\d+\)$/).click();
  const scheduleButton = page.getByRole('button', { name: `Schedule ${goalTask.title}` });
  await expect(scheduleButton).toBeVisible();
  await scheduleButton.click();

  const sheet = page.getByRole('dialog', { name: 'Calendar block' });
  await sheet.getByLabel('Start time').fill('10:15');
  await sheet.getByRole('button', { name: 'Save Calendar block' }).click();
  await expect(sheet).toBeHidden();
  await expect.poll(() => page.evaluate(({ key, taskId }) => {
    const tasks = JSON.parse(localStorage.getItem(key) ?? '[]') as Array<{
      id: string;
      scheduledDate?: string;
      scheduledTime?: string;
    }>;
    const task = tasks.find(candidate => candidate.id === taskId);
    return Boolean(task?.scheduledDate && task.scheduledTime === '10:15');
  }, { key: TASKS_KEY, taskId: goalTask.id })).toBe(true);
});

test('viewport metadata permits zoom and headings share the interface typeface', async ({ page }) => {
  await seed(page);
  await page.goto('/');
  const content = await page.locator('meta[name="viewport"]').getAttribute('content');
  expect(content).toBeTruthy();
  expect(content).not.toMatch(/user-scalable\s*=\s*no/i);
  expect(content).not.toMatch(/maximum-scale\s*=\s*1(?:\.0*)?(?:\s|,|$)/i);
  const bodyFont = await page.evaluate(() => getComputedStyle(document.body).fontFamily);
  await expect(page.getByRole('heading', { name: 'Today', exact: true })).toHaveCSS('font-family', bodyFont);
});
