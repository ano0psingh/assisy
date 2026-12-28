import { createContext, useContext, useState, useEffect, useLayoutEffect, type ReactNode } from 'react';
import { useAuth } from './AuthContext';
import { saveSettings } from '../store/unifiedStore';
import { SETTINGS_KEYS } from '../store/storageKeys';

type Theme = 'light' | 'dark';

/** Colours are defined in index.css under `[data-accent]`. */
export const ACCENTS = ['lime', 'pink', 'blue', 'orange'] as const;
export type Accent = typeof ACCENTS[number];

interface ThemeContextType {
  theme: Theme;
  toggleTheme: () => void;
  setTheme: (theme: Theme) => void;
  accent: Accent;
  setAccent: (accent: Accent) => void;
}

const ThemeContext = createContext<ThemeContextType | null>(null);

export function ThemeProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const [theme, setThemeState] = useState<Theme>(() => {
    const saved = localStorage.getItem(SETTINGS_KEYS.theme);
    if (saved === 'light' || saved === 'dark') return saved;
    return 'dark';
  });
  const [accent, setAccent] = useState<Accent>(() => {
    const saved = localStorage.getItem(SETTINGS_KEYS.accent);
    return ACCENTS.find((option) => option === saved) ?? 'lime';
  });

  useEffect(() => {
    localStorage.setItem(SETTINGS_KEYS.theme, theme);
    saveSettings({ theme }, user?.id ?? null);
    if (theme === 'dark') {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
    // The browser bar follows the app's theme, not the device's.
    document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
      meta.setAttribute('content', theme === 'dark' ? '#000000' : '#ffffff');
    });
  }, [theme, user?.id]);

  // Before paint, so a chosen colour never flashes lime first.
  useLayoutEffect(() => {
    document.documentElement.dataset.accent = accent;
  }, [accent]);

  useEffect(() => {
    localStorage.setItem(SETTINGS_KEYS.accent, accent);
    saveSettings({ accent }, user?.id ?? null);
  }, [accent, user?.id]);

  const toggleTheme = () => {
    setThemeState(prev => prev === 'light' ? 'dark' : 'light');
  };

  const setTheme = (newTheme: Theme) => {
    setThemeState(newTheme);
  };

  return (
    <ThemeContext.Provider value={{ theme, toggleTheme, setTheme, accent, setAccent }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }
  return context;
}
