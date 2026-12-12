import type {MetadataRoute} from 'next'

import {APP_COLORS, APP_DESCRIPTION, APP_NAME, APP_SHORT_NAME} from '@/lib/app'

const SHORTCUT_ICONS = [{src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png'}]

/** The web app manifest at `/manifest.webmanifest`, which makes the app installable (D-019). */
const manifest = (): MetadataRoute.Manifest => {
  return {
    id: '/',
    name: APP_NAME,
    short_name: APP_SHORT_NAME,
    description: APP_DESCRIPTION,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: APP_COLORS.light.background,
    theme_color: APP_COLORS.light.surface,
    icons: [
      {src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any'},
      {src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any'},
      {
        src: '/icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ],
    shortcuts: [
      {name: 'Meal plan', short_name: 'Meals', url: '/meals', icons: SHORTCUT_ICONS},
      {name: 'Inventory', url: '/inventory', icons: SHORTCUT_ICONS},
      {name: 'Grocery list', short_name: 'Groceries', url: '/grocery', icons: SHORTCUT_ICONS},
    ],
  }
}

export default manifest
