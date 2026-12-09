'use client'

import Link from 'next/link'
import {usePathname} from 'next/navigation'

const LINKS = [
  {href: '/', label: 'Home'},
  {href: '/meals', label: 'Meals'},
  {href: '/inventory', label: 'Inventory'},
  {href: '/grocery', label: 'Groceries'},
  {href: '/settings', label: 'Settings'},
] as const

const isActive = (pathname: string, href: string): boolean => {
  return href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`)
}

export const SiteNav: React.FC = () => {
  const pathname = usePathname()

  return (
    <nav aria-label="Main" className="flex flex-wrap gap-1">
      {LINKS.map(({href, label}) => {
        const active = isActive(pathname, href)
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? 'page' : undefined}
            className={
              active
                ? 'rounded-full bg-accent px-3 py-1 text-surface'
                : 'rounded-full px-3 py-1 text-muted hover:text-foreground'
            }
          >
            {label}
          </Link>
        )
      })}
    </nav>
  )
}
