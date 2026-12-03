import { useTr } from '@/i18n/locale'

export const PrivacyPage = () => {
  const t = useTr()
  return (
    <article className="mx-auto max-w-3xl px-4 py-8 md:py-12">
      <p className="font-mono text-[11px] tracking-[0.18em] text-acid">{t('ПРИВАТНОСТЬ', 'PRIVACY')}</p>
      <h1 className="font-display text-4xl">{t('Файлы остаются здесь', 'Files stay here')}</h1>
      <div className="mt-6 space-y-4 text-sm leading-relaxed text-paper-dim">
        <p>
          {t(
            'Видео, фотографии, шрифты и музыка обрабатываются в браузере. Студия не загружает их на свой сервер и не отправляет в платные AI API.',
            'Video, photos, fonts, and music are processed in the browser. The studio does not upload them to its server and does not send them to paid AI APIs.',
          )}
        </p>
        <p>
          {t(
            'При первом открытии приложение скачивает свой код. Модель распознавания речи скачивается только после явного запроса и кэшируется браузером. Для этого нужен интернет и доступ к Hugging Face.',
            'On the first open the app downloads its own code. The speech model downloads only after you ask for it, and the browser caches it. That needs a connection and access to Hugging Face.',
          )}
        </p>
        <p>
          {t(
            'Проекты лежат в IndexedDB этого браузера. Другое устройство их не увидит, пока вы не экспортируете архив. Очистка данных сайта удаляет проекты.',
            'Projects live in this browser’s IndexedDB. Another device will not see them until you export an archive. Clearing site data deletes the projects.',
          )}
        </p>
        <p>
          {t(
            'Загруженная музыка и шрифты должны быть вашими или свободными для вашего использования. Студия не проверяет права на чужие треки.',
            'Music and fonts you upload should be yours or free for you to use. The studio does not check rights on other people’s tracks.',
          )}
        </p>
        <p>
          {t(
            'Полная работа без сети не обещается: первая загрузка и модели требуют соединения. Оболочка PWA кэшируется после установки.',
            'Offline work is not promised: the first load and the models need a connection. The PWA shell is cached after install.',
          )}
        </p>
      </div>
    </article>
  )
}

export const NotFoundPage = () => {
  const t = useTr()
  return (
    <div className="px-4 py-16">
      <h1 className="font-display text-5xl">404</h1>
      <p className="mt-3 text-muted">{t('Такой страницы нет.', 'That page does not exist.')}</p>
    </div>
  )
}
