import {render, screen, within} from '@testing-library/react'
import {describe, expect, it} from 'vitest'

import {ExpiringSoonList} from './expiring-soon-list'

const TODAY = '2026-12-12'

const item = (
  id: string,
  name: string,
  overrides: Partial<React.ComponentProps<typeof ExpiringSoonList>['items'][number]> = {},
) => ({
  id,
  name,
  location: 'fridge' as const,
  dateAdded: '2026-12-01',
  expirationDate: null,
  locationChangedOn: null,
  previousLocation: null,
  ...overrides,
})

describe('ExpiringSoonList', () => {
  it('says so when nothing needs attention', () => {
    render(<ExpiringSoonList items={[]} today={TODAY} />)
    expect(screen.getByText('Nothing expiring soon.')).toBeDefined()
  })

  it('shows each item with its location, status and a link to edit it', () => {
    render(
      <ExpiringSoonList
        today={TODAY}
        items={[
          item('a', 'Cream', {expirationDate: '2026-12-11'}),
          item('b', 'Yogurt', {location: 'counter', expirationDate: '2026-12-14'}),
          item('c', 'Soup', {dateAdded: '2026-11-20'}),
          item('d', 'Chili', {
            dateAdded: '2026-10-01',
            locationChangedOn: '2026-12-04',
            previousLocation: 'freezer',
          }),
        ]}
      />,
    )
    const rows = within(screen.getByRole('list', {name: 'Items to use soon'})).getAllByRole(
      'listitem',
    )
    expect(rows.map((row) => row.textContent)).toEqual([
      'Cream · Fridge⚠ Expired yesterday',
      'Yogurt · Counter⚠ Expires in 2 days',
      'Soup · Fridge⚠ In the fridge 22 days, no expiration date',
      'Chili · Fridge⚠ Out of the freezer 8 days, no expiration date',
    ])
    expect(screen.getByRole('link', {name: 'Soup'}).getAttribute('href')).toBe('/inventory/c/edit')
    expect(screen.getByText('Expired yesterday').className).toContain('text-danger')
    expect(screen.getByText('Expires in 2 days').className).toContain('text-warning')
  })
})
