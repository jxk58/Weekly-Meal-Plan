'use client'

import Link from 'next/link'
import {usePathname} from 'next/navigation'
import {Suspense} from 'react'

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

type NavLinksProps = {
  /** The current path, or null while it isn't known yet (no link is marked). */
  pathname: string | null
}

const NavLinks: React.FC<NavLinksProps> = ({pathname}) => {
  return (
    <nav aria-label="Main" className="flex flex-wrap gap-1">
      {LINKS.map(({href, label}) => {
        const active = pathname !== null && isActive(pathname, href)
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

const ActiveNavLinks: React.FC = () => {
  return <NavLinks pathname={usePathname()} />
}

/**
 * The pathname of a route with a dynamic param (like `/inventory/[id]/edit`) is only known at
 * request time, so `usePathname()` suspends while prerendering. The fallback keeps the links in
 * the static shell and only the active marker waits for the request.
 */
export const SiteNav: React.FC = () => {
  return (
    <Suspense fallback={<NavLinks pathname={null} />}>
      <ActiveNavLinks />
    </Suspense>
  )
}
