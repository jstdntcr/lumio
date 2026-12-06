import { create } from 'zustand';

export type Theme = 'light' | 'dark' | 'system';
type ResolvedTheme = 'light' | 'dark';

function isTheme(value: string | null): value is Theme {
  return value === 'light' || value === 'dark' || value === 'system';
}

export function readTheme(): Theme {
  try {
    const saved = localStorage.getItem('lumio_theme');

    return isTheme(saved) ? saved : 'system';
  } catch {
    return 'system';
  }
}

export function resolveTheme(theme: Theme): ResolvedTheme {
  if (theme !== 'system') return theme;

  return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

const initialTheme = readTheme();

export const useTheme = create<{ theme: Theme; resolvedTheme: ResolvedTheme }>(() => ({
  theme: initialTheme,
  resolvedTheme: resolveTheme(initialTheme),
}));

function applyTheme(theme: Theme) {
  const resolvedTheme = resolveTheme(theme);

  document.documentElement.classList.toggle('dark', resolvedTheme === 'dark');
  document.documentElement.style.colorScheme = resolvedTheme;
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute('content', resolvedTheme === 'dark' ? '#1b1815' : '#f5ead8');
  useTheme.setState({ theme, resolvedTheme });
}

export function changeTheme(theme: Theme) {
  if (!isTheme(theme)) return;

  applyTheme(theme);

  try {
    localStorage.setItem('lumio_theme', theme);
  } catch {}
}

export function initializeTheme() {
  applyTheme(readTheme());

  const media = window.matchMedia?.('(prefers-color-scheme: dark)');
  const onSystemChange = () => {
    if (useTheme.getState().theme === 'system') applyTheme('system');
  };
  const onStorageChange = (event: StorageEvent) => {
    if (event.key !== 'lumio_theme' && event.key !== null) return;

    try {
      if (event.storageArea !== localStorage) return;
    } catch {
      return;
    }

    applyTheme(readTheme());
  };

  media?.addEventListener('change', onSystemChange);
  window.addEventListener('storage', onStorageChange);

  return () => {
    media?.removeEventListener('change', onSystemChange);
    window.removeEventListener('storage', onStorageChange);
  };
}
