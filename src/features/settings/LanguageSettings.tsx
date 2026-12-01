import { Check } from 'lucide-react'
import { LANGS, getLang, setLang, useT, type Lang } from '../../i18n'

/** ภาษา: Thai or English. Each name is written in its own language, so it can always be found. */
export function LanguageSettings() {
  const t = useT()
  const current = getLang()
  const names: Record<Lang, string> = { th: t.language.thai, en: t.language.english }

  return (
    <section className="space-y-3" aria-labelledby="language-heading">
      <h2 id="language-heading" className="font-medium">
        {t.language.heading}
      </h2>
      <p className="text-sm text-pretty">{t.language.hint}</p>
      <div className="flex gap-2" role="radiogroup" aria-labelledby="language-heading">
        {LANGS.map((lang) => {
          const selected = lang === current
          return (
            <button
              key={lang}
              type="button"
              role="radio"
              aria-checked={selected}
              lang={lang}
              className={`btn flex-1 ${selected ? 'btn-primary' : ''}`}
              onClick={() => setLang(lang)}
            >
              {selected && <Check aria-hidden size={18} />}
              {names[lang]}
            </button>
          )
        })}
      </div>
    </section>
  )
}
