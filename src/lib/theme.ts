import {APP_COLORS} from '@/lib/app'

/** The color theme choices on the Settings page (D-025). `system` follows the device. */
export const THEME_PREFERENCES = ['system', 'light', 'dark'] as const
export type ThemePreference = (typeof THEME_PREFERENCES)[number]

export const THEME_LABELS: Record<ThemePreference, string> = {
  system: 'Match device',
  light: 'Light',
  dark: 'Dark',
}

/** The `localStorage` key that keeps this device's choice. */
export const THEME_STORAGE_KEY = 'theme'

export const parseThemePreference = (value: unknown): ThemePreference =>
  value === 'light' || value === 'dark' ? value : 'system'

type ThemeColors = {light: string; dark: string}

/**
 * Applies a theme choice to the page: `data-theme` on `<html>` picks the colors in
 * `globals.css`, and the `theme-color` tags color the browser and installed app bars.
 * It must stay self-contained, because `THEME_SCRIPT` inlines its source.
 */
export const applyTheme = (preference: string | null, colors: ThemeColors): void => {
  const theme = preference === 'light' || preference === 'dark' ? preference : null
  const root = document.documentElement
  if (theme) root.dataset.theme = theme
  else delete root.dataset.theme
  document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]').forEach((meta) => {
    meta.content =
      colors[theme ?? ((meta.getAttribute('media') ?? '').includes('dark') ? 'dark' : 'light')]
  })
}

const THEME_COLORS: ThemeColors = {light: APP_COLORS.light.surface, dark: APP_COLORS.dark.surface}

export const applyThemePreference = (preference: ThemePreference): void => {
  applyTheme(preference, THEME_COLORS)
}

/**
 * Runs in `<head>` before the page paints, so a saved choice never flashes the other theme.
 * It runs again once the document has loaded, in case the `theme-color` tags come later.
 */
export const THEME_SCRIPT = `try{var a=${applyTheme.toString()},p=localStorage.getItem(${JSON.stringify(
  THEME_STORAGE_KEY,
)}),c=${JSON.stringify(THEME_COLORS)};a(p,c);document.addEventListener('DOMContentLoaded',function(){a(p,c)})}catch(e){}`
