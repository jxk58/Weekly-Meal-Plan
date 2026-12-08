'use client'

import {useFormStatus} from 'react-dom'

type PurchasedToggleProps = {
  name: string
  purchased: boolean
}

/**
 * The checkbox-style submit button inside a "mark purchased" form. While the form is sending,
 * it already shows the new state, so the tap feels instant. The form itself is a plain Server
 * Action form, so it works before hydration too.
 */
export const PurchasedToggle: React.FC<PurchasedToggleProps> = ({name, purchased}) => {
  const {pending} = useFormStatus()
  const checked = pending ? !purchased : purchased

  return (
    <button
      type="submit"
      role="checkbox"
      aria-checked={checked}
      aria-label={`${name} purchased`}
      className="flex size-6 shrink-0 items-center justify-center rounded border-2 border-accent text-sm font-bold aria-checked:bg-accent aria-checked:text-surface"
    >
      {checked ? '✓' : null}
    </button>
  )
}
