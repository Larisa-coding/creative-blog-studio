import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ACCOUNT_KEY, OWNER_EMAIL, planForEmail, readAccount, saveAccount } from '@/features/subscription/account'

describe('account', () => {
  beforeEach(() => {
    const store = new Map<string, string>()
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value)
      },
      removeItem: (key: string) => {
        store.delete(key)
      },
      clear: () => {
        store.clear()
      },
    })
  })

  it('gives the owner email a pro plan and remembers it', () => {
    expect(planForEmail(' LarisaMalioris@Yandex.ru ')).toBe('pro')
    expect(planForEmail('guest@example.com')).toBe('free')
    const saved = saveAccount('LarisaMalioris@Yandex.ru')
    expect(saved).toEqual({ email: OWNER_EMAIL, plan: 'pro' })
    expect(readAccount()).toEqual({ email: OWNER_EMAIL, plan: 'pro' })
    expect(localStorage.getItem(ACCOUNT_KEY)).toContain(OWNER_EMAIL)
  })

  it('keeps any other remembered email on the free plan', () => {
    saveAccount('guest@example.com')
    expect(readAccount()).toEqual({ email: 'guest@example.com', plan: 'free' })
  })
})
