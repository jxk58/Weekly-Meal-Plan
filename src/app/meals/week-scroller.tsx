'use client'

import {type ReactNode, useLayoutEffect, useRef} from 'react'

type WeekScrollerProps = {
  /** The day (`data-day`) to bring into view: the open day, else today. */
  day: string | null
  /** Whether that day holds an open form, which widens it, so it needs checking again. */
  open: boolean
  children: ReactNode
}

/**
 * The week row scrolls sideways when the window is too narrow for seven days (D-022). When the
 * open day or today is out of view, scroll the row (not the page) to show it.
 */
export const WeekScroller: React.FC<WeekScrollerProps> = ({day, open, children}) => {
  const ref = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    const scroller = ref.current
    if (!scroller || day === null) return
    const reveal = () => {
      const card = scroller.querySelector<HTMLElement>(`[data-day="${day}"]`)
      if (!card) return
      // The scroller is the day's offsetParent, so offsetLeft is its place in the row.
      const left = card.offsetLeft
      const right = left + card.offsetWidth
      if (left < scroller.scrollLeft || right > scroller.scrollLeft + scroller.clientWidth) {
        scroller.scrollLeft = Math.max(0, left - 8)
      }
    }
    reveal()
    // Columns animate to their new widths, so check again once they have settled.
    const timer = window.setTimeout(reveal, 350)
    return () => window.clearTimeout(timer)
  }, [day, open])

  return (
    <div ref={ref} className="relative overflow-x-auto overscroll-x-contain pb-2">
      {children}
    </div>
  )
}
