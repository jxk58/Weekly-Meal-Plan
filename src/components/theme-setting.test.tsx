import {cleanup, fireEvent, render, screen} from '@testing-library/react'
import {afterEach, describe, expect, it} from 'vitest'

import {ThemeSetting} from '@/components/theme-setting'
import {THEME_STORAGE_KEY} from '@/lib/theme'

afterEach(() => {
  cleanup()
  localStorage.clear()
  delete document.documentElement.dataset.theme
})

describe('ThemeSetting', () => {
  it('matches the device until a choice is saved', () => {
    render(<ThemeSetting />)
    expect(screen.getByRole<HTMLInputElement>('radio', {name: 'Match device'}).checked).toBe(true)
  })

  it('shows the saved choice', () => {
    localStorage.setItem(THEME_STORAGE_KEY, 'light')
    render(<ThemeSetting />)
    expect(screen.getByRole<HTMLInputElement>('radio', {name: 'Light'}).checked).toBe(true)
  })

  it('saves and applies a choice at once, and clears it for Match device', () => {
    render(<ThemeSetting />)

    fireEvent.click(screen.getByRole('radio', {name: 'Dark'}))
    expect(screen.getByRole<HTMLInputElement>('radio', {name: 'Dark'}).checked).toBe(true)
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark')
    expect(document.documentElement.dataset.theme).toBe('dark')

    fireEvent.click(screen.getByRole('radio', {name: 'Match device'}))
    expect(localStorage.getItem(THEME_STORAGE_KEY)).toBeNull()
    expect(document.documentElement.dataset.theme).toBeUndefined()
  })
})
