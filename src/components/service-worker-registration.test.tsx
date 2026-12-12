import {cleanup, render, waitFor} from '@testing-library/react'
import {afterEach, describe, expect, it, vi} from 'vitest'

import {ServiceWorkerRegistration} from './service-worker-registration'

const setServiceWorker = (value: unknown) => {
  Object.defineProperty(navigator, 'serviceWorker', {value, configurable: true})
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  Reflect.deleteProperty(navigator, 'serviceWorker')
})

describe('ServiceWorkerRegistration', () => {
  it('registers the service worker for the whole site and skips the HTTP cache', () => {
    const register = vi.fn().mockResolvedValue({})
    setServiceWorker({register})
    render(<ServiceWorkerRegistration />)
    expect(register).toHaveBeenCalledWith('/sw.js', {scope: '/', updateViaCache: 'none'})
  })

  it('does nothing in browsers without service workers', () => {
    expect('serviceWorker' in navigator).toBe(false)
    const {container} = render(<ServiceWorkerRegistration />)
    expect(container.innerHTML).toBe('')
  })

  it('logs a failed registration instead of throwing', async () => {
    const error = new Error('blocked')
    setServiceWorker({register: vi.fn().mockRejectedValue(error)})
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    render(<ServiceWorkerRegistration />)
    await waitFor(() =>
      expect(log).toHaveBeenCalledWith('Service worker registration failed', error),
    )
  })
})
