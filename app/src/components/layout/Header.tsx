import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import {
  Check,
  Download,
  LogIn,
  LogOut,
  Moon,
  Newspaper,
  Search,
  Settings,
  Sun,
  Timer,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { QuickAddTask } from '../tasks/QuickAddTask';
import { ACCENTS, useTheme } from '../../context/ThemeContext';
import { setOverlayEnvironment } from '../../lib/overlayEnvironment';
import { DataExportImport } from '../common/DataPortability';
import { SyncStatus } from '../common/SyncStatus';
import { ExpandableModal } from '../common/ExpandableModal';
import { LoginModal } from '../auth/LoginModal';
import { AccountSettings } from '../auth/AccountSettings';
import { useAuth } from '../../context/AuthContext';
import { Ring } from '../ui/Ring';
import { useDialogFocus } from '../../hooks/useDialogFocus';
import { FEATURES } from '../../lib/features';
import { saveSettings } from '../../store/unifiedStore';
import {
  isPrimaryDestinationActive,
  PRIMARY_NAV_ITEMS,
  useInboxCount,
} from './navigation';

interface HeaderProps {
  onOpenFocusTimer?: () => void;
}

const utilityButtonClass =
  'ui-control ui-button ui-button--ghost flex w-full items-center gap-3 px-3 text-left';

const sidebarItemClass =
  'flex min-h-12 w-full items-center justify-center gap-4 rounded-[var(--radius-md)] px-3 font-semibold transition-colors lg:justify-start';
const sidebarToolClass =
  'text-[var(--ink-muted)] hover:text-[var(--ink)]';

const brandMark = (
  <span className="h-7 w-7 shrink-0" aria-hidden="true">
    <Ring value={0.78} size={28} stroke={7} />
  </span>
);

export function Header({ onOpenFocusTimer }: HeaderProps) {
  const { pathname } = useLocation();
  const { theme, toggleTheme, accent, setAccent } = useTheme();
  const { user, signOut, isConfigured } = useAuth();
  const inboxCount = useInboxCount();
  const inboxLabel = inboxCount > 99 ? '99+' : inboxCount;
  const [utilityOpen, setUtilityOpen] = useState(false);
  const [dataModalOpen, setDataModalOpen] = useState(false);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [accountModalOpen, setAccountModalOpen] = useState(false);
  const utilityDialogRef = useDialogFocus<HTMLDivElement>(utilityOpen);
  const accountDialogRef = useDialogFocus<HTMLDivElement>(accountModalOpen);

  useEffect(() => {
    if (!utilityOpen) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setUtilityOpen(false);
    };
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [utilityOpen]);

  const popupOpen = utilityOpen || accountModalOpen;
  useEffect(() => {
    if (!popupOpen) return;
    setOverlayEnvironment(true);
    return () => setOverlayEnvironment(false);
  }, [popupOpen]);

  const [soundsOn, setSoundsOn] = useState(true);
  const openUtilities = () => {
    setSoundsOn(localStorage.getItem('achievement_sounds_enabled') !== 'false');
    setUtilityOpen(true);
  };
  const toggleSounds = () => {
    setSoundsOn(!soundsOn);
    saveSettings({ achievement_sounds_enabled: String(!soundsOn) }, user?.id ?? null);
  };

  const closeUtilities = () => setUtilityOpen(false);

  const triggerSearch = () => {
    closeUtilities();
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true }));
  };

  return (
    <>
      <aside className="sticky top-0 z-40 hidden h-screen w-[4.5rem] shrink-0 glass-chrome flex-col px-3 pb-4 pt-[calc(env(safe-area-inset-top,0px)+1.5rem)] md:flex lg:w-[14.5rem]">
        <Link
          to="/"
          className="mb-6 flex items-center justify-center gap-2 text-[1.4375rem] font-extrabold tracking-[-0.03em] text-[var(--ink)] [font-stretch:115%] lg:justify-start lg:px-2"
          aria-label="Assisy Today"
        >
          {brandMark}
          <span className="hidden lg:inline">Assisy</span>
        </Link>

        <QuickAddTask />

        <nav className="mt-4 space-y-1" aria-label="Primary">
          {PRIMARY_NAV_ITEMS.map(item => {
            const active = isPrimaryDestinationActive(pathname, item.to);
            const showCount = item.to === '/tasks' && inboxCount > 0;
            return (
              <span key={item.to} className="relative block">
                <NavLink
                  to={item.to}
                  title={item.label}
                  aria-current={active ? 'page' : undefined}
                  className={`${sidebarItemClass} ${
                    active
                      ? 'glass text-[var(--ink)]'
                      : 'text-[var(--ink-muted)] hover:text-[var(--ink)]'
                  }`}
                >
                  <item.icon size={21} className={`shrink-0 ${active ? 'text-[var(--action)]' : ''}`} aria-hidden="true" />
                  <span className="sr-only lg:not-sr-only">{item.label}</span>
                </NavLink>
                {showCount && (
                  <span
                    className="pointer-events-none absolute right-1 top-1 min-w-4 rounded-full bg-[var(--action)] px-1 text-center text-[10px] font-semibold leading-4 tabular-nums text-[var(--action-ink)] lg:right-3 lg:top-1/2 lg:-translate-y-1/2 lg:bg-transparent lg:px-0 lg:text-[0.8125rem] lg:font-medium lg:text-[var(--ink-muted)]"
                    aria-hidden="true"
                  >
                    {inboxLabel}
                  </span>
                )}
              </span>
            );
          })}
        </nav>

        <div className="mt-auto space-y-1">
          <button type="button" onClick={triggerSearch} title="Search" className={`${sidebarItemClass} ${sidebarToolClass}`}>
            <Search size={21} className="shrink-0" aria-hidden="true" />
            <span className="sr-only lg:not-sr-only">Search</span>
          </button>
          <button
            type="button"
            onClick={openUtilities}
            title="Settings"
            aria-expanded={utilityOpen}
            aria-haspopup="dialog"
            className={`${sidebarItemClass} ${sidebarToolClass}`}
          >
            <Settings size={21} className="shrink-0" aria-hidden="true" />
            <span className="sr-only lg:not-sr-only">Settings</span>
          </button>
        </div>
      </aside>

      <header className="glass-chrome safe-area-pt sticky top-0 z-40 text-[var(--ink)] md:hidden">
        <div className="flex h-14 items-center pl-4 pr-1">
          <Link to="/" className="flex items-center gap-2 text-lg font-extrabold tracking-[-0.03em] [font-stretch:115%]" aria-label="Assisy Today">
            {brandMark}
            <span>Assisy</span>
          </Link>
          <button
            type="button"
            onClick={triggerSearch}
            className="ui-control ui-icon-button ml-auto inline-flex items-center justify-center"
            aria-label="Search"
          >
            <Search size={20} aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={openUtilities}
            className="ui-control ui-icon-button inline-flex items-center justify-center"
            aria-label="Settings"
            aria-expanded={utilityOpen}
            aria-haspopup="dialog"
          >
            <Settings size={20} aria-hidden="true" />
          </button>
        </div>
      </header>

      {utilityOpen && (
        <div className="fixed inset-0 z-[60]">
          <button
            type="button"
            className="absolute inset-0 bg-[var(--surface-overlay)]"
            onClick={closeUtilities}
            aria-label="Close settings"
          />
          <div
            ref={utilityDialogRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="utility-menu-title"
            tabIndex={-1}
            className="absolute inset-y-0 right-0 flex w-[min(22rem,calc(100vw-2rem))] flex-col bg-[var(--surface-raised)] text-[var(--ink)] shadow-[var(--shadow-elevated)] outline-none"
          >
            <div className="flex h-14 items-center justify-between border-b border-[var(--rule)] px-4">
              <h2 id="utility-menu-title" className="text-base">Settings</h2>
              <button
                type="button"
                onClick={closeUtilities}
                className="ui-control ui-icon-button inline-flex items-center justify-center"
                aria-label="Close settings"
              >
                <X size={18} aria-hidden="true" />
              </button>
            </div>

            {user && (
              <div className="border-b border-[var(--rule)] px-4 py-3">
                <SyncStatus />
              </div>
            )}

            <div className="flex-1 overflow-y-auto p-3">
              {FEATURES.feed && (
                <nav className="mb-3 border-b border-[var(--rule)] pb-3" aria-label="Utility destination">
                  <NavLink
                    to="/feed"
                    onClick={closeUtilities}
                    className={({ isActive }) =>
                      `${utilityButtonClass} ${isActive ? 'bg-[var(--state-selected)] text-[var(--ink)]' : ''}`
                    }
                  >
                    <Newspaper size={17} aria-hidden="true" />
                    <span>Feed</span>
                  </NavLink>
                </nav>
              )}

              <fieldset className="mb-3 border-b border-[var(--rule)] px-3 pb-6 pt-1">
                <legend className="pb-3 text-sm font-semibold text-[var(--ink)]">Your colour</legend>
                <div className="flex gap-3">
                  {ACCENTS.map((option) => (
                    <label key={option} data-accent={option} className="accent-swatch">
                      <input
                        type="radio"
                        name="accent"
                        value={option}
                        checked={accent === option}
                        onChange={() => setAccent(option)}
                        className="sr-only"
                      />
                      <span className="sr-only capitalize">{option}</span>
                      <Check size={20} strokeWidth={3.5} aria-hidden="true" />
                    </label>
                  ))}
                </div>
              </fieldset>

              <div className="space-y-1 border-b border-[var(--rule)] pb-3">
                {onOpenFocusTimer && (
                  <button
                    type="button"
                    onClick={() => {
                      closeUtilities();
                      onOpenFocusTimer();
                    }}
                    className={utilityButtonClass}
                  >
                    <Timer size={17} aria-hidden="true" />
                    <span>Focus timer</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    closeUtilities();
                    setDataModalOpen(true);
                  }}
                  className={utilityButtonClass}
                >
                  <Download size={17} aria-hidden="true" />
                  <span>Backup &amp; restore</span>
                </button>
                <button type="button" onClick={toggleTheme} className={utilityButtonClass}>
                  {theme === 'dark' ? <Sun size={17} aria-hidden="true" /> : <Moon size={17} aria-hidden="true" />}
                  <span>{theme === 'dark' ? 'Use light theme' : 'Use dark theme'}</span>
                </button>
                <button type="button" onClick={toggleSounds} className={utilityButtonClass}>
                  {soundsOn ? <Volume2 size={17} aria-hidden="true" /> : <VolumeX size={17} aria-hidden="true" />}
                  <span>{soundsOn ? 'Turn off achievement sounds' : 'Turn on achievement sounds'}</span>
                </button>
              </div>

              {isConfigured && (
                <div className="space-y-1 pt-3">
                  {user ? (
                    <>
                      <p className="truncate px-3 pb-2 text-xs text-[var(--ink-muted)]">{user.email}</p>
                      <button
                        type="button"
                        onClick={() => {
                          closeUtilities();
                          setAccountModalOpen(true);
                        }}
                        className={utilityButtonClass}
                      >
                        <Settings size={17} aria-hidden="true" />
                        <span>Account settings</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void signOut();
                          closeUtilities();
                        }}
                        className={utilityButtonClass}
                      >
                        <LogOut size={17} aria-hidden="true" />
                        <span>Sign out</span>
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        closeUtilities();
                        setLoginModalOpen(true);
                      }}
                      className={utilityButtonClass}
                    >
                      <LogIn size={17} aria-hidden="true" />
                      <span>Sign in</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <ExpandableModal
        isOpen={dataModalOpen}
        onClose={() => setDataModalOpen(false)}
        title="Backup & Restore"
        icon={<Download className="h-5 w-5 text-[var(--action)]" />}
      >
        {() => (
          <div className="p-6">
            <DataExportImport onClose={() => setDataModalOpen(false)} />
          </div>
        )}
      </ExpandableModal>

      <LoginModal isOpen={loginModalOpen} onClose={() => setLoginModalOpen(false)} />

      {accountModalOpen && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
          <button
            type="button"
            className="absolute inset-0 bg-[var(--surface-overlay)]"
            onClick={() => setAccountModalOpen(false)}
            aria-label="Close account settings"
          />
          <div className="relative w-full max-w-sm overflow-hidden rounded-[2rem] bg-[var(--surface-raised)] shadow-[var(--shadow-elevated)]">
            <div
              ref={accountDialogRef}
              role="dialog"
              aria-modal="true"
              aria-label="Account settings"
              tabIndex={-1}
              className="outline-none"
            >
              <AccountSettings onClose={() => setAccountModalOpen(false)} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
