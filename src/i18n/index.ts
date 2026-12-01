// Language switch. Thai is the default; English is chosen in ตั้งค่า › ภาษา.
// The choice is a preference of this device, so it lives in its own localStorage
// key and not in the backed-up data.
import { useSyncExternalStore } from 'react'
import { en } from './en'
import { th, type Messages } from './th'
import type { Person } from '../domain/types'

export type Lang = 'th' | 'en'
export const LANGS: readonly Lang[] = ['th', 'en']
export type { Messages }

const KEY = 'owlet:lang'
const listeners = new Set<() => void>()

function stored(): Lang {
  try {
    const value = localStorage.getItem(KEY)
    return value === 'en' ? 'en' : 'th'
  } catch {
    return 'th'
  }
}

let lang: Lang = stored()
if (typeof document !== 'undefined') document.documentElement.lang = lang

export const getLang = (): Lang => lang

export function setLang(next: Lang): void {
  if (next === lang) return
  lang = next
  try {
    localStorage.setItem(KEY, next)
  } catch {
    // The choice still holds until the app is closed.
  }
  if (typeof document !== 'undefined') document.documentElement.lang = next
  for (const listener of listeners) listener()
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The messages in the current language. For code that is not a component. */
export const msg = (): Messages => (lang === 'en' ? en : th)

/** The messages in the current language; the component re-renders when it changes. */
export function useT(): Messages {
  useSyncExternalStore(subscribe, getLang)
  return msg()
}

/** A person's name as shown. "เรา" is the record's name; it reads "Me" in English. */
export const personName = (person: Pick<Person, 'name' | 'isMe' | 'needsName'>): string =>
  person.isMe ? msg().me : person.needsName ? msg().unknownName : person.name

/** Date format for the current language, e.g. `27 พ.ย. 2026` or `27 Nov 2026`. */
export const dateLocale = (): string => (lang === 'en' ? 'en-GB' : 'th-TH-u-ca-gregory')
