/** Closes the sheet the normal way, so Esc and the button behave the same. */
export function closeSheet(event: { currentTarget: HTMLElement }): void {
  event.currentTarget.closest('dialog')?.close()
}
