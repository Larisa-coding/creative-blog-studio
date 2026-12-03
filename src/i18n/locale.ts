import { create } from 'zustand'

export type Locale = 'ru' | 'en'

const KEY = 'creative-studio-locale'

const readLocale = (): Locale => {
  try {
    return localStorage.getItem(KEY) === 'en' ? 'en' : 'ru'
  } catch {
    return 'ru'
  }
}

const applyLang = (locale: Locale) => {
  if (typeof document !== 'undefined') document.documentElement.lang = locale
}

type LocaleState = {
  locale: Locale
  setLocale: (locale: Locale) => void
}

export const useLocaleStore = create<LocaleState>((set) => ({
  locale: readLocale(),
  setLocale: (locale) => {
    try {
      localStorage.setItem(KEY, locale)
    } catch {
      /* private mode keeps the choice for this tab */
    }
    applyLang(locale)
    set({ locale })
  },
}))

applyLang(readLocale())

export const currentLocale = (): Locale => useLocaleStore.getState().locale

export const tr = (ru: string, en: string): string => (currentLocale() === 'en' ? en : ru)

export const useLocale = (): Locale => useLocaleStore((state) => state.locale)

export const useTr = (): ((ru: string, en: string) => string) => {
  const locale = useLocale()
  return (ru, en) => (locale === 'en' ? en : ru)
}
