// @vitest-environment node
import {readdirSync, readFileSync} from 'node:fs'
import {join} from 'node:path'

import {describe, expect, it} from 'vitest'

import {APP_COLORS} from '@/lib/app'

// The color tokens live in globals.css (D-023). These tests keep the copies that can't read
// CSS variables in step with it, and keep components on the semantic tokens.

const root = process.cwd()
const read = (path: string): string => readFileSync(join(root, path), 'utf8')

const css = read('src/app/globals.css')

/** `--color-pine-600: #2f6f4f` and friends: the ramps. */
const ramps = new Map(
  [...css.matchAll(/--color-([a-z]+-\d+):\s*(#[0-9a-f]{6});/g)].map(([, name, hex]) => [name, hex]),
)

type Mode = 'light' | 'dark'

const step = (name: string): string => {
  const hex = ramps.get(name)
  if (!hex) throw new Error(`missing ramp step ${name}`)
  return hex
}

/** `--accent: light-dark(var(--color-pine-600), var(--color-pine-300))`, resolved to hex. */
const tokens: Record<Mode, Record<string, string>> = {light: {}, dark: {}}
for (const [, name, light, dark] of css.matchAll(
  /--([a-z]+):\s*light-dark\(var\(--color-([a-z]+-\d+)\),\s*var\(--color-([a-z]+-\d+)\)\);/g,
)) {
  tokens.light[name] = step(light)
  tokens.dark[name] = step(dark)
}

const SEMANTIC = [
  'background',
  'surface',
  'foreground',
  'muted',
  'border',
  'accent',
  'danger',
  'warning',
]

const luminance = (hex: string): number => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

const contrast = (a: string, b: string): number => {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

const sourceFiles = (dir: string): string[] =>
  readdirSync(join(root, dir), {withFileTypes: true, recursive: true})
    .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
    .map((entry) => join(entry.parentPath, entry.name))

describe('color tokens', () => {
  it('has four full ramps from 50 to 950', () => {
    const steps = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]
    for (const family of ['ink', 'pine', 'poppy', 'mustard']) {
      for (const step of steps)
        expect(ramps.has(`${family}-${step}`), `${family}-${step}`).toBe(true)
    }
  })

  it.each<Mode>(['light', 'dark'])(
    'maps every semantic token to a ramp step in %s mode',
    (mode) => {
      expect(Object.keys(tokens[mode]).sort()).toEqual([...SEMANTIC].sort())
    },
  )

  it.each<Mode>(['light', 'dark'])('keeps text readable in %s mode (WCAG AA)', (mode) => {
    const t = tokens[mode]
    for (const text of ['foreground', 'muted', 'accent', 'danger', 'warning']) {
      for (const bg of ['background', 'surface']) {
        expect(contrast(t[text], t[bg]), `${text} on ${bg}`).toBeGreaterThanOrEqual(4.5)
      }
    }
    // Buttons put the page color on an accent or danger fill.
    expect(contrast(t.background, t.accent)).toBeGreaterThanOrEqual(4.5)
    expect(contrast(t.background, t.danger)).toBeGreaterThanOrEqual(4.5)
  })

  it.each<Mode>(['light', 'dark'])('matches the installed app colors in %s mode', (mode) => {
    expect(APP_COLORS[mode]).toEqual({
      surface: tokens[mode].surface,
      background: tokens[mode].background,
    })
  })

  it('matches the offline page', () => {
    const html = read('public/offline.html')
    const blocks = [...html.matchAll(/:root\s*\{([^}]*)\}/g)].map(([, body]) => body)
    const offline = blocks.map((block) =>
      Object.fromEntries(
        [...block.matchAll(/--([a-z]+):\s*(#[0-9a-f]{6});/g)].map(([, name, hex]) => [name, hex]),
      ),
    )
    expect(offline).toHaveLength(2)
    for (const [index, mode] of (['light', 'dark'] as const).entries()) {
      expect(Object.keys(offline[index]).length).toBeGreaterThan(0)
      for (const [name, hex] of Object.entries(offline[index])) {
        expect(hex, `offline.html ${mode} --${name}`).toBe(tokens[mode][name])
      }
    }
  })

  it('matches the app icon', () => {
    const svg = read('src/app/icon.svg')
    expect(svg).toContain(`fill="${tokens.light.accent}"`)
    expect(svg).toContain(`stroke="${tokens.light.surface}"`)
  })

  it('keeps components on the tokens, not raw colors or dark: variants', () => {
    const palette =
      'slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose|white|black'
    const rawClass = new RegExp(`\\b[a-z-]+-(?:${palette})(?:-\\d+)?(?:/\\d+)?\\b`)
    const offenders: string[] = []
    for (const file of sourceFiles('src')) {
      if (file.endsWith('.test.ts') || file.endsWith('.test.tsx')) continue
      readFileSync(file, 'utf8')
        .split('\n')
        .forEach((line, index) => {
          // `dark:` would follow only the device, not the Settings choice (D-025).
          const found =
            line.match(rawClass) ?? line.match(/#[0-9a-fA-F]{6}\b/) ?? line.match(/\bdark:[a-z]/)
          if (found) offenders.push(`${file.slice(root.length + 1)}:${index + 1} ${found[0]}`)
        })
    }
    // src/lib/app.ts holds the hex copies checked above.
    expect(offenders.filter((line) => !line.startsWith('src/lib/app.ts'))).toEqual([])
  })
})
