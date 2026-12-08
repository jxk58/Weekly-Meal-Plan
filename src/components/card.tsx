import type {ReactNode} from 'react'

type CardProps = {
  title?: ReactNode
  children: ReactNode
}

export const Card: React.FC<CardProps> = ({title, children}) => {
  return (
    <section className="rounded-xl border border-border bg-surface px-4 py-3">
      {title ? <h2 className="mb-2 text-lg font-semibold">{title}</h2> : null}
      {children}
    </section>
  )
}

type EmptyProps = {
  children: ReactNode
}

export const Empty: React.FC<EmptyProps> = ({children}) => {
  return <p className="my-1 text-muted">{children}</p>
}
