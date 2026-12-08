import {cleanup, fireEvent, render, screen} from '@testing-library/react'
import {afterEach, describe, expect, it, vi} from 'vitest'

import {ConfirmSubmitButton} from './confirm-submit-button'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const renderInForm = () => {
  const onSubmit = vi.fn((event: React.FormEvent) => event.preventDefault())
  render(
    <form onSubmit={onSubmit}>
      <ConfirmSubmitButton confirmMessage="Remove Milk?">Remove</ConfirmSubmitButton>
    </form>,
  )
  return onSubmit
}

describe('ConfirmSubmitButton', () => {
  it('submits when the user confirms', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true)
    const onSubmit = renderInForm()
    fireEvent.click(screen.getByRole('button', {name: 'Remove'}))
    expect(confirm).toHaveBeenCalledWith('Remove Milk?')
    expect(onSubmit).toHaveBeenCalledOnce()
  })

  it('does nothing when the user cancels', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(false)
    const onSubmit = renderInForm()
    fireEvent.click(screen.getByRole('button', {name: 'Remove'}))
    expect(onSubmit).not.toHaveBeenCalled()
  })
})
