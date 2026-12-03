import { useEffect, useState } from 'react'
import { getSettings, saveSettings, storageEstimate } from '@/database/projects'
import type { AppSettings } from '@/types/project'
import { Button } from '@/components/ui'
import { PRICE_NOTES } from '@/features/subscription/entitlements'
import { formatBytes } from '@/utils/helpers'

export const SettingsPage = () => {
  const [settings, setSettings] = useState<AppSettings>({ performanceMode: 'auto' })
  const [storage, setStorage] = useState<{ usage: number; quota: number } | null>(null)
  const [cloudflare, setCloudflare] = useState('')
  const [checking, setChecking] = useState(false)

  useEffect(() => {
    void getSettings().then(setSettings)
    void storageEstimate().then(setStorage)
  }, [])

  const update = (next: AppSettings) => {
    setSettings(next)
    void saveSettings(next)
  }

  const ratio = storage && storage.quota ? storage.usage / storage.quota : 0

  const checkCloudflare = () => {
    setChecking(true)
    setCloudflare('')
    void fetch('/api/cloudflare/status')
      .then(async (response) => {
        const payload = (await response.json()) as { ok?: boolean; error?: string; model?: string }
        if (payload.ok) setCloudflare(`Токен принят. Модель ${payload.model ?? 'Workers AI'} доступна.`)
        else setCloudflare(payload.error || 'Проверка не прошла')
      })
      .catch(() => setCloudflare('Сервер проверки не ответил'))
      .finally(() => setChecking(false))
  }

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-0 md:py-12">
      <p className="font-mono text-[11px] tracking-[0.18em] text-acid">НАСТРОЙКИ</p>
      <h1 className="font-display text-4xl">Студия на этом устройстве</h1>
      <section className="mt-8 border border-line p-4">
        <h2 className="font-display text-xl">Режим обработки</h2>
        <p className="mt-2 text-sm text-muted">
          Авто смотрит на WebCodecs и WebGPU. Совместимость снижает разрешение экспорта до 720p.
        </p>
        <select
          className="mt-4 border border-line bg-ink px-3 py-2"
          value={settings.performanceMode}
          aria-label="Режим обработки"
          onChange={(event) => update({ performanceMode: event.target.value as AppSettings['performanceMode'] })}
        >
          <option value="auto">Авто</option>
          <option value="performance">Performance</option>
          <option value="balanced">Balanced</option>
          <option value="compatibility">Compatibility</option>
        </select>
      </section>
      <section className="mt-4 border border-line p-4">
        <h2 className="font-display text-xl">Хранилище</h2>
        <p className="mt-2 text-sm">
          {storage ? `${formatBytes(storage.usage)} из примерно ${formatBytes(storage.quota)}` : 'Оценка недоступна'}
        </p>
        <div className="mt-3 h-2 bg-panel">
          <div className="h-full bg-acid" style={{ width: `${Math.min(100, ratio * 100)}%` }} />
        </div>
        {ratio > 0.8 && <p className="mt-2 text-sm text-signal">Место заканчивается. Удалите проекты или скачайте архивы.</p>}
        <p className="mt-3 text-sm text-muted">
          IndexedDB не гарантирует сохранность. Браузер может стереть данные. Держите копии важных проектов.
        </p>
      </section>
      <section className="mt-4 border border-line p-4">
        <h2 className="font-display text-xl">Cloudflare</h2>
        <p className="mt-2 text-sm text-muted">
          Проверка спрашивает Workers AI с сервера. Токен в браузер не приходит. Расход нейронов смотри в панели Cloudflare, раздел Workers AI, график Usage. Сутки сбрасываются в 08:00 по Иркутску.
        </p>
        <Button className="mt-4" disabled={checking} onClick={checkCloudflare}>
          {checking ? 'Проверяем…' : 'Проверить токен'}
        </Button>
        {cloudflare && <p className="mt-3 text-sm">{cloudflare}</p>}
      </section>
      <section className="mt-4 border border-line p-4">
        <h2 className="font-display text-xl">Тариф</h2>
        <p className="mt-2 text-sm">Сейчас активен бесплатный тариф. PRO не включается локальным флагом.</p>
        <ul className="mt-3 space-y-1 text-sm text-paper-dim">
          <li>Бесплатно: часть шаблонов, базовые субтитры и цветокор, один автомонтаж в день, знак на видео.</li>
          <li>PRO, когда появится проверка оплаты: полный каталог, экспорт без знака, больше лимитов.</li>
          <li>{PRICE_NOTES.monthly}</li>
          <li>{PRICE_NOTES.yearly}</li>
        </ul>
        <p className="mt-3 text-sm text-muted">Кнопки покупки нет: без серверной проверки оплаты она была бы фиктивной.</p>
      </section>
    </div>
  )
}
