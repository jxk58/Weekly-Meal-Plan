import type {ReactNode} from 'react'

export const INPUT_CLASS =
  'w-full rounded-md border border-border bg-background px-3 py-2 text-foreground aria-[invalid=true]:border-red-600'

export const PRIMARY_BUTTON_CLASS =
  'rounded-md bg-accent px-4 py-2 font-semibold text-surface disabled:opacity-60'

export const SECONDARY_BUTTON_CLASS =
  'rounded-md border border-border px-3 py-1.5 text-sm text-foreground hover:bg-background'

type FieldProps = {
  id: string
  label: string
  errors?: string[]
  className?: string
  children: ReactNode
}

/** A labelled control with its errors underneath. The control should use `errorId(id)`. */
export const Field: React.FC<FieldProps> = ({id, label, errors, className, children}) => {
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-1 block text-sm font-medium">
        {label}
      </label>
      {children}
      {errors?.length ? (
        <p id={errorId(id)} className="mt-1 text-sm text-red-700 dark:text-red-400">
          {errors.join('. ')}
        </p>
      ) : null}
    </div>
  )
}

export const errorId = (id: string): string => `${id}-error`

/** Props that tie a control to its error message for screen readers. */
export const invalidProps = (id: string, errors?: string[]) => {
  return errors?.length ? {'aria-invalid': true, 'aria-describedby': errorId(id)} : {}
}

type FormErrorProps = {
  errors?: string[]
}

export const FormError: React.FC<FormErrorProps> = ({errors}) => {
  if (!errors?.length) return null
  return (
    <p role="alert" className="text-sm text-red-700 dark:text-red-400">
      {errors.join('. ')}
    </p>
  )
}
