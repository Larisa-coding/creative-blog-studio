import { TEMPLATES } from '@/features/carousel/catalog'

export type PlanId = 'free' | 'pro'

export type Entitlements = {
  plan: PlanId
  dailyMontages: number
  watermarkVideo: boolean
  templateIds: string[] | 'all'
  subtitleStyleIds: string[] | 'all'
  grades: 'basic' | 'all'
}

export const FREE_SUBTITLE_STYLES = ['lower-classic', 'karaoke-pop', 'center-block', 'outline-poster']
export const BASIC_GRADES = ['off', 'natural', 'clean', 'contrast'] as const

export const entitlementsFor = (plan: PlanId): Entitlements => {
  if (plan === 'pro') {
    return {
      plan,
      dailyMontages: 100,
      watermarkVideo: false,
      templateIds: 'all',
      subtitleStyleIds: 'all',
      grades: 'all',
    }
  }
  return {
    plan: 'free',
    dailyMontages: 1,
    watermarkVideo: true,
    templateIds: TEMPLATES.filter((template) => !template.pro).map((template) => template.id),
    subtitleStyleIds: FREE_SUBTITLE_STYLES,
    grades: 'basic',
  }
}

export const canUseTemplate = (templateId: string, entitlements: Entitlements): boolean =>
  entitlements.templateIds === 'all' || entitlements.templateIds.includes(templateId)

export const canUseSubtitle = (styleId: string, entitlements: Entitlements): boolean =>
  entitlements.subtitleStyleIds === 'all' || entitlements.subtitleStyleIds.includes(styleId)

export const canUseGrade = (grade: string, entitlements: Entitlements): boolean =>
  entitlements.grades === 'all' || (BASIC_GRADES as readonly string[]).includes(grade)

export const PRICE_NOTES = {
  monthly: '990 ₽ / месяц — гипотеза, не оферта',
  yearly: '6 990 ₽ / год — гипотеза, не оферта',
}
