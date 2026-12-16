import {cleanup, fireEvent, render, screen} from '@testing-library/react'
import {afterEach, describe, expect, it, vi} from 'vitest'

import {
  DISCARD_LINK_ATTRIBUTE,
  DISCARD_MESSAGE,
  formIsDirty,
  useUnsavedChangesGuard,
} from './unsaved-changes'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const Fields: React.FC = () => {
  return (
    <form aria-label="Meal form">
      <input type="hidden" name="id" defaultValue="1" />
      <input aria-label="Name" defaultValue="Soup" />
      <textarea aria-label="Notes" defaultValue="" />
      <select aria-label="Meal" defaultValue="lunch">
        <option value="lunch">Lunch</option>
        <option value="dinner">Dinner</option>
      </select>
    </form>
  )
}

const form = () => screen.getByRole('form', {name: 'Meal form'}) as HTMLFormElement

describe('formIsDirty', () => {
  it('is clean as rendered', () => {
    render(<Fields />)
    expect(formIsDirty(form())).toBe(false)
  })

  it.each([
    ['a text field', 'Name', 'Stew'],
    ['a text box', 'Notes', 'extra salt'],
    ['a select', 'Meal', 'dinner'],
  ])('notices a change to %s', (_label, field, value) => {
    render(<Fields />)
    fireEvent.change(screen.getByLabelText(field), {target: {value}})
    expect(formIsDirty(form())).toBe(true)
  })

  it('is clean again once a field goes back to its value', () => {
    render(<Fields />)
    const name = screen.getByLabelText('Name')
    fireEvent.change(name, {target: {value: 'Stew'}})
    fireEvent.change(name, {target: {value: 'Soup'}})
    expect(formIsDirty(form())).toBe(false)
  })
})

type GuardedProps = {
  dirty: boolean
}

const Guarded: React.FC<GuardedProps> = ({dirty}) => {
  useUnsavedChangesGuard(dirty)
  return (
    <>
      <a href="#other">Other week</a>
      <a href="#cancel" {...{[DISCARD_LINK_ATTRIBUTE]: ''}}>
        Cancel
      </a>
    </>
  )
}

/** Click a link and report whether the click was let through. */
const click = (name: string): boolean =>
  fireEvent.click(screen.getByRole('link', {name}), {button: 0})

describe('useUnsavedChangesGuard', () => {
  it('lets links through without asking when nothing changed', () => {
    const confirm = vi.spyOn(window, 'confirm')
    render(<Guarded dirty={false} />)
    expect(click('Other week')).toBe(true)
    expect(confirm).not.toHaveBeenCalled()
  })

  it('asks before leaving with changes, and stays when the answer is no', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    render(<Guarded dirty />)
    expect(click('Other week')).toBe(false)
    expect(confirm).toHaveBeenCalledWith(DISCARD_MESSAGE)
  })

  it('leaves when the answer is yes', () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<Guarded dirty />)
    expect(click('Other week')).toBe(true)
  })

  it('never asks for Cancel, which discards on purpose', () => {
    const confirm = vi.spyOn(window, 'confirm')
    render(<Guarded dirty />)
    expect(click('Cancel')).toBe(true)
    expect(confirm).not.toHaveBeenCalled()
  })

  it('asks the browser to confirm closing or reloading the page', () => {
    render(<Guarded dirty />)
    const event = new Event('beforeunload', {cancelable: true})
    window.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
  })
})
