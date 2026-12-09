// @vitest-environment node
import {describe, expect, it, vi} from 'vitest'

vi.mock('server-only', () => ({}))

const {CLIENT_OPTIONS} = await import('./client')

describe('database client options', () => {
  // Supabase's transaction pooler (port 6543) never answers pipelined queries, so two queries
  // sent at once (Promise.all on the grocery page) hung that connection and every later page.
  it('never pipelines queries on a connection', () => {
    expect(CLIENT_OPTIONS.max_pipeline).toBe(1)
  })

  it('turns off prepared statements for the transaction pooler (D-005)', () => {
    expect(CLIENT_OPTIONS.prepare).toBe(false)
  })

  it('gives up on a query the pooler never answers instead of hanging the page', () => {
    expect(CLIENT_OPTIONS.query_timeout).toBeGreaterThan(0)
    expect(CLIENT_OPTIONS.query_timeout).toBeLessThanOrEqual(30)
    expect(CLIENT_OPTIONS.connect_timeout).toBeGreaterThan(0)
    expect(CLIENT_OPTIONS.connect_timeout).toBeLessThanOrEqual(30)
  })
})
