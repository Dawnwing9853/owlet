import { useEffect, useRef, type ReactNode } from 'react'

/** A bottom sheet. Closes with Esc, the backdrop's cancel, or `onClose`. */
export function Sheet({
  title,
  titleId,
  children,
  onClose,
}: {
  title: string
  titleId: string
  children: ReactNode
  onClose: () => void
}) {
  const dialog = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const element = dialog.current
    if (element && !element.open) element.showModal()
  }, [])

  return (
    <dialog ref={dialog} className="sheet" aria-labelledby={titleId} onClose={onClose}>
      <h2 id={titleId} className="text-lg font-medium wrap-anywhere">
        {title}
      </h2>
      {children}
    </dialog>
  )
}
