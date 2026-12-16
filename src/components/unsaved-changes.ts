'use client'

import {useEffect} from 'react'

export const DISCARD_MESSAGE = 'You have unsaved changes. Leave without saving?'

/** A link with this attribute discards the form on purpose (Cancel), so it never asks. */
export const DISCARD_LINK_ATTRIBUTE = 'data-discards-changes'

/** Whether any field of `form` differs from the value it was rendered with. */
export const formIsDirty = (form: HTMLFormElement): boolean => {
  for (const element of Array.from(form.elements)) {
    if (element instanceof HTMLInputElement) {
      if (element.type === 'hidden' || element.type === 'submit' || element.type === 'button') {
        continue
      }
      if (element.type === 'checkbox' || element.type === 'radio') {
        if (element.checked !== element.defaultChecked) return true
      } else if (element.value !== element.defaultValue) {
        return true
      }
    } else if (element instanceof HTMLTextAreaElement) {
      if (element.value !== element.defaultValue) return true
    } else if (element instanceof HTMLSelectElement) {
      for (const option of Array.from(element.options)) {
        if (option.selected !== option.defaultSelected) return true
      }
    }
  }
  return false
}

/** A click that the browser would open in the same tab, so leaving would lose the form. */
const isSameTabClick = (event: MouseEvent, link: HTMLAnchorElement): boolean =>
  event.button === 0 &&
  !event.metaKey &&
  !event.ctrlKey &&
  !event.shiftKey &&
  !event.altKey &&
  (link.target === '' || link.target === '_self') &&
  !link.hasAttribute('download')

/**
 * While `dirty`, ask before any link click or page unload throws the form away. The click
 * listener runs in the capture phase on `document`, before Next's `<Link>` handler, so a "no"
 * stops the client-side navigation too.
 */
export const useUnsavedChangesGuard = (dirty: boolean): void => {
  useEffect(() => {
    if (!dirty) return

    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
      // Older browsers show the prompt only when returnValue is set.
      event.returnValue = ''
    }

    const onClick = (event: MouseEvent) => {
      if (!(event.target instanceof Element)) return
      const link = event.target.closest('a[href]')
      if (!(link instanceof HTMLAnchorElement)) return
      if (link.hasAttribute(DISCARD_LINK_ATTRIBUTE) || !isSameTabClick(event, link)) return
      if (window.confirm(DISCARD_MESSAGE)) return
      event.preventDefault()
      event.stopPropagation()
    }

    window.addEventListener('beforeunload', onBeforeUnload)
    document.addEventListener('click', onClick, true)
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      document.removeEventListener('click', onClick, true)
    }
  }, [dirty])
}
