/**
 * When the control that has focus disappears (a prompt closes, a row is
 * deleted), focus would fall to the top of the page. This sends it somewhere
 * sensible once the next render has happened.
 */
export function focusAfterRender(elementId: string, options?: FocusOptions): void {
  requestAnimationFrame(() => document.getElementById(elementId)?.focus(options))
}
