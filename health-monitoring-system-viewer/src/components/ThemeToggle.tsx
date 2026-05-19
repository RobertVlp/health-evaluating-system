import type { Theme } from '../hooks/useTheme';

type Props = {
  theme: Theme;
  onToggle: () => void;
};

const SunIcon = (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="4" />
    <path d="M12 2v2M12 20v2M2 12h2M20 12h2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
  </svg>
);

const MoonIcon = (
  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z" />
  </svg>
);

export function ThemeToggle({ theme, onToggle }: Props) {
  const isDark = theme === 'dark';
  return (
    <button
      type="button"
      className="theme-toggle"
      onClick={onToggle}
      aria-pressed={isDark}
      aria-label={isDark ? 'Comută la modul luminos' : 'Comută la modul întunecat'}
      title={isDark ? 'Comută la modul luminos' : 'Comută la modul întunecat'}
    >
      <span className="theme-toggle-icon" aria-hidden="true">
        {isDark ? SunIcon : MoonIcon}
      </span>
      <span className="theme-toggle-label">{isDark ? 'Luminos' : 'Întunecat'}</span>
    </button>
  );
}
