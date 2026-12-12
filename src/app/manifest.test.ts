// @vitest-environment node
import {existsSync} from 'node:fs'
import {join} from 'node:path'

import {describe, expect, it} from 'vitest'

import manifest from './manifest'

const publicFile = (url: string): string => join(process.cwd(), 'public', url)

describe('manifest', () => {
  it('opens the app full screen from the home screen', () => {
    const result = manifest()
    expect(result.name).toBe('Meal Planner')
    expect(result.short_name).toBe('Meals')
    expect(result.display).toBe('standalone')
    expect(result.start_url).toBe('/')
    expect(result.scope).toBe('/')
  })

  it('has the 192 and 512 pixel icons and a maskable icon that installers need', () => {
    const icons = manifest().icons ?? []
    expect(icons.map(({sizes, purpose}) => `${sizes} ${purpose}`)).toEqual([
      '192x192 any',
      '512x512 any',
      '512x512 maskable',
    ])
  })

  it('points every icon and shortcut at a file in public/', () => {
    const result = manifest()
    const icons = [
      ...(result.icons ?? []),
      ...(result.shortcuts ?? []).flatMap((shortcut) => shortcut.icons ?? []),
    ]
    for (const {src} of icons) expect(existsSync(publicFile(src)), src).toBe(true)
  })

  it('has shortcuts to the main sections', () => {
    expect(manifest().shortcuts?.map(({url}) => url)).toEqual(['/meals', '/inventory', '/grocery'])
  })
})
