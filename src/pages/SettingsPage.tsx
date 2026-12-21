import { useEffect, useState } from 'react'
import { getSettings, saveSettings, storageEstimate } from '@/database/projects'
import type { AppSettings } from '@/types/project'
import { Button } from '@/components/ui'
import { clearAccount, saveAccount, useAccount } from '@/features/subscription/account'
import { PRICE_NOTES } from '@/features/subscription/entitlements'
import { useTr } from '@/i18n/locale'
import { formatBytes } from '@/utils/helpers'

export const SettingsPage = () => {
  const [settings, setSettings] = useState<AppSettings>({ performanceMode: 'auto' })
  const [storage, setStorage] = useState<{ usage: number; quota: number } | null>(null)
  const [cloudflare, setCloudflare] = useState('')
  const [checking, setChecking] = useState(false)
  const account = useAccount()
  const [email, setEmail] = useState(account?.email ?? '')

  useEffect(() => {
    void getSettings().then(setSettings)
    void storageEstimate().then(setStorage)
  }, [])

  const update = (next: AppSettings) => {
    setSettings(next)
    void saveSettings(next)
  }

  const ratio = storage && storage.quota ? storage.usage / storage.quota : 0
  const t = useTr()

  const checkCloudflare = () => {
    setChecking(true)
    setCloudflare('')
    void fetch('/api/cloudflare/status')
      .then(async (response) => {
        const payload = (await response.json()) as { ok?: boolean; error?: string; model?: string }
        if (payload.ok) setCloudflare(t(`Токен принят. Модель ${payload.model ?? 'Workers AI'} доступна.`, `Token accepted. Model ${payload.model ?? 'Workers AI'} is available.`))
        else setCloudflare(payload.error || t('Проверка не прошла', 'The check failed'))
      })
      .catch(() => setCloudflare(t('Сервер проверки не ответил', 'The check server did not answer')))
      .finally(() => setChecking(false))
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-0 md:py-12">
      <p className="font-mono text-[11px] tracking-[0.18em] text-acid">{t('НАСТРОЙКИ', 'SETTINGS')}</p>
      <h1 className="font-display text-4xl">{t('Студия на этом устройстве', 'Studio on this device')}</h1>
      <section className="mt-8 border border-line p-4">
        <h2 className="font-display text-xl">{t('Режим обработки', 'Processing mode')}</h2>
        <p className="mt-2 text-sm text-muted">
          {t('Авто смотрит на WebCodecs и WebGPU. Совместимость снижает разрешение экспорта до 720p.', 'Auto looks at WebCodecs and WebGPU. Compatibility lowers export to 720p.')}
        </p>
        <select
          className="mt-4 border border-line bg-ink px-3 py-2"
          value={settings.performanceMode}
          aria-label={t('Режим обработки', 'Processing mode')}
          onChange={(event) => update({ performanceMode: event.target.value as AppSettings['performanceMode'] })}
        >
          <option value="auto">{t('Авто', 'Auto')}</option>
          <option value="performance">Performance</option>
          <option value="balanced">Balanced</option>
          <option value="compatibility">Compatibility</option>
        </select>
      </section>
      <section className="mt-4 border border-line p-4">
        <h2 className="font-display text-xl">{t('Хранилище', 'Storage')}</h2>
        <p className="mt-2 text-sm">
          {storage ? `${formatBytes(storage.usage)} ${t('из примерно', 'of about')} ${formatBytes(storage.quota)}` : t('Оценка недоступна', 'Estimate unavailable')}
        </p>
        <div className="mt-3 h-2 bg-panel">
          <div className="h-full bg-acid" style={{ width: `${Math.min(100, ratio * 100)}%` }} />
        </div>
        {ratio > 0.8 && <p className="mt-2 text-sm text-signal">{t('Место заканчивается. Удалите проекты или скачайте архивы.', 'Space is running out. Delete projects or download archives.')}</p>}
        <p className="mt-3 text-sm text-muted">
          {t('IndexedDB не гарантирует сохранность. Браузер может стереть данные. Держите копии важных проектов.', 'IndexedDB does not guarantee storage. The browser can erase the data. Keep copies of important projects.')}
        </p>
      </section>
      <section className="mt-4 border border-line p-4">
        <h2 className="font-display text-xl">Cloudflare</h2>
        <p className="mt-2 text-sm text-muted">
          {t('Проверка спрашивает Workers AI с сервера. Токен в браузер не приходит. Расход нейронов смотри в панели Cloudflare, раздел Workers AI, график Usage. Сутки сбрасываются в 08:00 по Иркутску.', 'The check asks Workers AI from the server. The token never reaches the browser. Neuron use is in the Cloudflare dashboard, Workers AI, the Usage chart. The day resets at 08:00 Irkutsk time.')}
        </p>
        <Button className="mt-4" disabled={checking} onClick={checkCloudflare}>
          {checking ? t('Проверяем…', 'Checking…') : t('Проверить токен', 'Check token')}
        </Button>
        {cloudflare && <p className="mt-3 text-sm">{cloudflare}</p>}
      </section>
      <section className="mt-4 border border-line p-4">
        <h2 className="font-display text-xl">{t('Тариф', 'Plan')}</h2>
        <p className="mt-2 text-sm">
          {account?.plan === 'pro'
            ? t(`Вошли как ${account.email}. На этом устройстве открыт PRO: все шаблоны и экспорт без знака.`, `Signed in as ${account.email}. PRO is open on this device: every template, and export without the mark.`)
            : account
              ? t(`Вошли как ${account.email}. Тариф бесплатный.`, `Signed in as ${account.email}. The plan is free.`)
              : t('Сейчас активен бесплатный тариф. Почта запоминается на этом устройстве.', 'The free plan is active. The email is remembered on this device.')}
        </p>
        <label className="mt-4 block text-sm">
          {t('Почта', 'Email')}
          <input
            className="mt-1 w-full border border-line bg-ink px-3 py-2"
            type="email"
            autoComplete="email"
            aria-label={t('Почта', 'Email')}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <div className="mt-3 flex gap-2">
          <Button
            onClick={() => {
              const saved = saveAccount(email)
              if (!saved) return
              setEmail(saved.email)
            }}
          >
            {t('Войти', 'Sign in')}
          </Button>
          {account && (
            <Button
              tone="ghost"
              onClick={() => {
                clearAccount()
                setEmail('')
              }}
            >
              {t('Выйти', 'Sign out')}
            </Button>
          )}
        </div>
        <ul className="mt-3 space-y-1 text-sm text-paper-dim">
          <li>{t('Бесплатно: часть шаблонов, базовые субтитры и цветокор, один автомонтаж в день, знак на видео.', 'Free: some templates, basic subtitles and color, one auto-edit a day, a mark on the video.')}</li>
          <li>{t('PRO, когда появится проверка оплаты: полный каталог, экспорт без знака, больше лимитов.', 'PRO, once payment can be checked: the full catalog, export without the mark, higher limits.')}</li>
          <li>{t(PRICE_NOTES.monthly, '990 ₽ / month — a guess, not an offer')}</li>
          <li>{t(PRICE_NOTES.yearly, '6 990 ₽ / year — a guess, not an offer')}</li>
        </ul>
        <p className="mt-3 text-sm text-muted">{t('Кнопки покупки нет: без серверной проверки оплаты она была бы фиктивной.', 'There is no buy button: without a server payment check it would be fake.')}</p>
      </section>
    </div>
  )
}
