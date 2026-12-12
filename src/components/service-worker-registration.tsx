'use client'

import {useEffect} from 'react'

import {SERVICE_WORKER_URL} from '@/lib/app'

/**
 * Registers the service worker that makes the app installable and shows an offline page
 * (D-019). `updateViaCache: 'none'` makes the browser check for a new worker on every load.
 * Renders nothing.
 */
export const ServiceWorkerRegistration: React.FC = () => {
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return
    navigator.serviceWorker
      .register(SERVICE_WORKER_URL, {scope: '/', updateViaCache: 'none'})
      .catch((error: unknown) => {
        console.error('Service worker registration failed', error)
      })
  }, [])

  return null
}
