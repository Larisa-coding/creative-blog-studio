import { useSyncExternalStore } from 'react'
import type { PlanId } from '@/features/subscription/entitlements'

export const ACCOUNT_KEY = 'creative-studio-account'
export const OWNER_EMAIL = 'larisamalioris@yandex.ru'

export type Account = {
  email: string
  plan: PlanId
}

const listeners = new Set<() => void>()
let cachedRaw: string | null | undefined
let cachedAccount: Account | null = null

const normalizeEmail = (email: string): string => email.trim().toLowerCase()

export const planForEmail = (email: string): PlanId => (normalizeEmail(email) === OWNER_EMAIL ? 'pro' : 'free')

const validEmail = (email: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)

export const readAccount = (): Account | null => {
  if (typeof localStorage === 'undefined') return null
  const raw = localStorage.getItem(ACCOUNT_KEY)
  if (raw === cachedRaw) return cachedAccount
  cachedRaw = raw
  if (!raw) {
    cachedAccount = null
    return null
  }
  try {
    const parsed = JSON.parse(raw) as { email?: string }
    const email = normalizeEmail(parsed.email ?? '')
    cachedAccount = validEmail(email) ? { email, plan: planForEmail(email) } : null
    return cachedAccount
  } catch {
    cachedAccount = null
    return null
  }
}

const emit = () => {
  cachedRaw = undefined
  for (const listener of listeners) listener()
}

export const saveAccount = (email: string): Account | null => {
  const next = normalizeEmail(email)
  if (!validEmail(next)) return null
  const account = { email: next, plan: planForEmail(next) }
  localStorage.setItem(ACCOUNT_KEY, JSON.stringify({ email: account.email }))
  emit()
  return account
}

export const clearAccount = () => {
  localStorage.removeItem(ACCOUNT_KEY)
  emit()
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export const useAccount = (): Account | null => useSyncExternalStore(subscribe, readAccount, () => null)

export const usePlan = (): PlanId => useAccount()?.plan ?? 'free'
