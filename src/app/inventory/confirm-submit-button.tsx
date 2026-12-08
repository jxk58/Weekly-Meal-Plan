'use client'

import type {ReactNode} from 'react'

type ConfirmSubmitButtonProps = {
  /** Asked before submitting. Without JavaScript the form submits without asking. */
  confirmMessage: string
  className?: string
  'aria-label'?: string
  children: ReactNode
}

export const ConfirmSubmitButton: React.FC<ConfirmSubmitButtonProps> = ({
  confirmMessage,
  children,
  ...props
}) => {
  return (
    <button
      type="submit"
      {...props}
      onClick={(event) => {
        if (!window.confirm(confirmMessage)) event.preventDefault()
      }}
    >
      {children}
    </button>
  )
}
