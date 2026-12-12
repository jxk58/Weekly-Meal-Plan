import type {NextConfig} from 'next'

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // Browsers must always fetch the service worker fresh, so a fix reaches installed apps on
  // their next load (D-019).
  headers: async () => [
    {
      source: '/sw.js',
      headers: [
        {key: 'Content-Type', value: 'application/javascript; charset=utf-8'},
        {key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate'},
      ],
    },
  ],
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
}

export default nextConfig
