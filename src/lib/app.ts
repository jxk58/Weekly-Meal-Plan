/** App identity shared by the root layout's metadata and the web app manifest (D-019). */
export const APP_NAME = 'Meal Planner'

/** The name under the home screen icon, where there's room for about 12 characters. */
export const APP_SHORT_NAME = 'Meals'

export const APP_DESCRIPTION = 'Weekly meal planning, food inventory and grocery lists.'

/**
 * Colors for the installed app's title bar and splash screen, which can't read CSS variables.
 * They copy the header's `--surface` and the page's `--background` from `src/app/globals.css`
 * (D-023); `src/app/theme.test.ts` fails if they drift.
 */
export const APP_COLORS = {
  light: {surface: '#ffffff', background: '#f7f7f5'},
  dark: {surface: '#1f2428', background: '#161a1d'},
} as const

/** The service worker's URL. It lives in `public/` so it can control the whole origin. */
export const SERVICE_WORKER_URL = '/sw.js'
