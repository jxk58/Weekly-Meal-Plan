import type {Metadata, Viewport} from 'next'
import Link from 'next/link'

import {ServiceWorkerRegistration} from '@/components/service-worker-registration'
import {SiteNav} from '@/components/site-nav'
import {TimezoneCookie} from '@/components/timezone-cookie'
import {APP_COLORS, APP_DESCRIPTION, APP_NAME, APP_SHORT_NAME} from '@/lib/app'
import {THEME_SCRIPT} from '@/lib/theme'

import './globals.css'

// The manifest link and the icon links come from app/manifest.ts and the icon files in app/.
export const metadata: Metadata = {
  applicationName: APP_NAME,
  title: {default: APP_NAME, template: `%s · ${APP_NAME}`},
  description: APP_DESCRIPTION,
  // Added to an iPhone's home screen, the app opens full screen under this name (D-019).
  appleWebApp: {capable: true, title: APP_SHORT_NAME, statusBarStyle: 'default'},
  // Next emits only the standard `mobile-web-app-capable`; older iOS versions read this one.
  other: {'apple-mobile-web-app-capable': 'yes'},
  // Keep iOS from turning quantities and dates into phone number links.
  formatDetection: {telephone: false, date: false, address: false, email: false},
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: [
    {media: '(prefers-color-scheme: light)', color: APP_COLORS.light.surface},
    {media: '(prefers-color-scheme: dark)', color: APP_COLORS.dark.surface},
  ],
}

const RootLayout: React.FC<LayoutProps<'/'>> = ({children}) => {
  return (
    // The theme script sets data-theme before React hydrates, so the attribute can differ.
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* A saved light or dark choice (D-025), applied before the first paint. */}
        <script dangerouslySetInnerHTML={{__html: THEME_SCRIPT}} />
      </head>
      <body className="min-h-dvh font-sans antialiased">
        <header className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-border bg-surface px-4 py-3">
          <Link href="/" className="font-bold text-foreground no-underline">
            Meal Planner
          </Link>
          <SiteNav />
        </header>
        <main className="mx-auto max-w-5xl p-4">{children}</main>
        <TimezoneCookie />
        <ServiceWorkerRegistration />
      </body>
    </html>
  )
}

export default RootLayout
