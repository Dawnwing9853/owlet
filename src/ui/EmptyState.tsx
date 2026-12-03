import type { ReactNode } from 'react'

/**
 * An empty list or month: the owl mascot, one line saying what to do next, and optionally the
 * button that does it (P6, "the owl lives in the details").
 */
export function EmptyState({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="space-y-3 py-6 text-center">
      <img
        src={`${import.meta.env.BASE_URL}icons/mascot.svg`}
        alt=""
        width={96}
        height={96}
        className="mx-auto"
        data-testid="mascot"
      />
      <p>{children}</p>
      {action}
    </div>
  )
}
