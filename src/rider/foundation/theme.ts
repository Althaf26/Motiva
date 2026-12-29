export type ThemePreference = 'system' | 'light' | 'dark';
export const themeKey = 'motiva.rider.theme';

// Only the two explicit preferences override the CSS system default.
export const initialThemeScript = `try {
  const theme = localStorage.getItem("${themeKey}");
  if (theme === "light" || theme === "dark") document.documentElement.dataset.riderTheme = theme;
} catch {}`;

export function readTheme(): ThemePreference {
  try {
    const theme = localStorage.getItem(themeKey);
    if (theme === 'light' || theme === 'dark') return theme;
  } catch {
    // Private browsing can deny access to storage.
  }
  return 'system';
}
