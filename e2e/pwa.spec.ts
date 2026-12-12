import {expect, type Page, test} from '@playwright/test'

// The installable app (D-019): manifest, icons, iOS tags, the service worker and its
// offline page. Both projects run Chromium, so the installability check uses its DevTools.

const waitForServiceWorker = async (page: Page) => {
  await page.goto('/')
  await page.evaluate(() => navigator.serviceWorker.ready)
  // A worker controls pages loaded after it activates.
  await page.reload()
  await expect
    .poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller)))
    .toBe(true)
}

test('serves a manifest that opens the app full screen, with icons that load', async ({
  request,
}) => {
  const response = await request.get('/manifest.webmanifest')
  expect(response.ok()).toBe(true)
  expect(response.headers()['content-type']).toContain('application/manifest+json')

  const manifest = (await response.json()) as {
    name: string
    display: string
    start_url: string
    icons: {src: string}[]
  }
  expect(manifest).toMatchObject({name: 'Meal Planner', display: 'standalone', start_url: '/'})
  for (const {src} of manifest.icons) {
    const icon = await request.get(src)
    expect(icon.ok(), src).toBe(true)
    expect(icon.headers()['content-type'], src).toBe('image/png')
  }
})

test('links the manifest, the home screen icon and the iOS full screen tags', async ({page}) => {
  await page.goto('/')
  const head = page.locator('head')
  // After hydration Next can add the metadata tags to <head> a second time (the server HTML has
  // them once), which made this test flaky once the dashboard streamed data. Check the first.
  await expect(head.locator('link[rel="manifest"]').first()).toHaveAttribute(
    'href',
    '/manifest.webmanifest',
  )
  await expect(head.locator('link[rel="apple-touch-icon"]').first()).toHaveAttribute(
    'sizes',
    '180x180',
  )
  await expect(head.locator('meta[name="apple-mobile-web-app-capable"]').first()).toHaveAttribute(
    'content',
    'yes',
  )
  await expect(head.locator('meta[name="apple-mobile-web-app-title"]').first()).toHaveAttribute(
    'content',
    'Meals',
  )
  await expect(head.locator('meta[name="theme-color"]')).toHaveCount(2)

  const appleIcon = await page.request.get(
    (await head.locator('link[rel="apple-touch-icon"]').first().getAttribute('href'))!,
  )
  expect(appleIcon.ok()).toBe(true)
})

test('serves the service worker uncached', async ({request}) => {
  const response = await request.get('/sw.js')
  expect(response.ok()).toBe(true)
  expect(response.headers()['content-type']).toContain('javascript')
  expect(response.headers()['cache-control']).toContain('no-cache')
})

test('is installable', async ({page}) => {
  await waitForServiceWorker(page)
  const cdp = await page.context().newCDPSession(page)
  const {installabilityErrors} = await cdp.send('Page.getInstallabilityErrors')
  expect(installabilityErrors).toEqual([])
})

test('caches only the offline page, never data pages', async ({page}) => {
  await waitForServiceWorker(page)
  await page.goto('/meals')
  await page.goto('/inventory')

  const cached = await page.evaluate(async () => {
    const names = await caches.keys()
    const urls = await Promise.all(
      names.map(async (name) => {
        const requests = await (await caches.open(name)).keys()
        return requests.map(({url}) => new URL(url).pathname)
      }),
    )
    return urls.flat()
  })
  expect(cached).toEqual(['/offline.html'])
})

test('shows an offline page when a page cannot load, and recovers', async ({page, context}) => {
  await waitForServiceWorker(page)

  await context.setOffline(true)
  await page.goto('/meals')
  await expect(page.getByRole('heading', {name: "You're offline"})).toBeVisible()
  await expect(page).toHaveURL('/meals')

  await context.setOffline(false)
  await page.getByRole('link', {name: 'Try again'}).click()
  await expect(page.getByRole('heading', {level: 1, name: 'Meal plan'})).toBeVisible()
})
