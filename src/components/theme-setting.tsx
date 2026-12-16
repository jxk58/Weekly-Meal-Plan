'use client'

import {useSyncExternalStore} from 'react'

import {
  applyThemePreference,
  parseThemePreference,
  THEME_LABELS,
  THEME_PREFERENCES,
  THEME_STORAGE_KEY,
  type ThemePreference,
} from '@/lib/theme'

const listeners = new Set<() => void>()

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

const readPreference = (): ThemePreference => {
  try {
    return parseThemePreference(localStorage.getItem(THEME_STORAGE_KEY))
  } catch {
    return 'system'
  }
}

const savePreference = (preference: ThemePreference): void => {
  try {
    if (preference === 'system') localStorage.removeItem(THEME_STORAGE_KEY)
    else localStorage.setItem(THEME_STORAGE_KEY, preference)
  } catch {
    // Storage can be blocked (private modes); the choice then lasts until the page reloads.
  }
  applyThemePreference(preference)
  listeners.forEach((listener) => listener())
}

/**
 * Light, dark or match the device (D-025). The choice is kept in this browser's
 * `localStorage`, so each device has its own, and applied at once without a server round trip.
 */
export const ThemeSetting: React.FC = () => {
  const preference = useSyncExternalStore(subscribe, readPreference, () => 'system' as const)

  return (
    <fieldset>
      <legend className="sr-only">Color theme</legend>
      <div className="flex flex-wrap gap-2">
        {THEME_PREFERENCES.map((option) => (
          <label
            key={option}
            className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-border px-4 has-checked:border-accent has-checked:bg-accent has-checked:text-surface has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
          >
            <input
              type="radio"
              name="theme"
              value={option}
              checked={preference === option}
              onChange={() => savePreference(option)}
              className="sr-only"
            />
            {THEME_LABELS[option]}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
