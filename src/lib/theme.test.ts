import {afterEach, beforeEach, describe, expect, it} from 'vitest'

import {APP_COLORS} from '@/lib/app'
import {
  applyThemePreference,
  parseThemePreference,
  THEME_SCRIPT,
  THEME_STORAGE_KEY,
} from '@/lib/theme'

const addThemeColorTags = () => {
  document.head.innerHTML = `
    <meta name="theme-color" media="(prefers-color-scheme: light)" content="${APP_COLORS.light.surface}">
    <meta name="theme-color" media="(prefers-color-scheme: dark)" content="${APP_COLORS.dark.surface}">`
}

const themeColors = () =>
  [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')].map((m) => m.content)

const runThemeScript = () => {
  // The same string the root layout inlines in <head>.
  new Function(THEME_SCRIPT)()
}

beforeEach(addThemeColorTags)
afterEach(() => {
  localStorage.clear()
  delete document.documentElement.dataset.theme
})

describe('parseThemePreference', () => {
  it('keeps light and dark and treats anything else as system', () => {
    expect(parseThemePreference('light')).toBe('light')
    expect(parseThemePreference('dark')).toBe('dark')
    expect(parseThemePreference('system')).toBe('system')
    expect(parseThemePreference(null)).toBe('system')
    expect(parseThemePreference('purple')).toBe('system')
  })
})

describe('applyThemePreference', () => {
  it('forces dark mode and colors both bars dark', () => {
    applyThemePreference('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(themeColors()).toEqual([APP_COLORS.dark.surface, APP_COLORS.dark.surface])
  })

  it('forces light mode and colors both bars light', () => {
    applyThemePreference('light')
    expect(document.documentElement.dataset.theme).toBe('light')
    expect(themeColors()).toEqual([APP_COLORS.light.surface, APP_COLORS.light.surface])
  })

  it('goes back to following the device', () => {
    applyThemePreference('dark')
    applyThemePreference('system')
    expect(document.documentElement.dataset.theme).toBeUndefined()
    expect(themeColors()).toEqual([APP_COLORS.light.surface, APP_COLORS.dark.surface])
  })
})

describe('THEME_SCRIPT', () => {
  it('applies the saved choice', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'dark')
    runThemeScript()
    expect(document.documentElement.dataset.theme).toBe('dark')
    expect(themeColors()).toEqual([APP_COLORS.dark.surface, APP_COLORS.dark.surface])
  })

  it('leaves the page on the device setting with no saved choice or a bad one', () => {
    runThemeScript()
    expect(document.documentElement.dataset.theme).toBeUndefined()
    localStorage.setItem(THEME_STORAGE_KEY, '<script>')
    runThemeScript()
    expect(document.documentElement.dataset.theme).toBeUndefined()
  })
})
