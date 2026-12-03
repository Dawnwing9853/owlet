import type { ReactNode } from 'react'
import { Mascot } from './Mascot'

/**
 * An empty list or month: the owl mascot, one line saying what to do next, and optionally the
 * button that does it (P6, "the owl lives in the details"). Tapping the owl throws coins.
 */
export function EmptyState({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="space-y-3 py-6 text-center">
      <Mascot />
      <p>{children}</p>
      {action}
    </div>
  )
}
