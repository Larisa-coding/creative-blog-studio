# Технологии

Версии зафиксированы в `package-lock.json`. Лицензии — в `THIRD_PARTY_LICENSES.md`.

| Пакет | Зачем |
| --- | --- |
| React, React Router | интерфейс и маршруты |
| TypeScript, Vite | типы и сборка |
| Tailwind CSS 4 | токены и вёрстка |
| Zustand | прогресс задачи и баннер обновления |
| Zod | проверка архива проекта |
| Dexie | IndexedDB |
| Konva, React Konva | холст карусели |
| Mediabunny | чтение и запись видео в браузере |
| Comlink | worker анализа звука и Whisper |
| JSZip | zip слайдов и архив проекта |
| Motion | появление превью ролика на главной |
| Lucide React | иконки разделов в шапке |
| Sonner | уведомления |
| React Dropzone | загрузка файлов |
| Culori | перевод усреднённых цветов фото в hex |
| Transformers.js | локальный Whisper, только по запросу |
| ONNX Runtime Web | транзитивная зависимость Transformers.js |
| Fontsource | OFL-шрифты с кириллицей |
| vite-plugin-pwa | manifest и service worker |
| Vitest, Testing Library, Playwright | тесты |
| ESLint, Prettier | стиль |

FFmpeg.wasm не подключён. FFmpeg использовался только на машине разработки, чтобы собрать тестовый ролик `e2e/fixtures/speech-gap.mp4`.

WaveSurfer был установлен и удалён: визуализация волны не вошла в этот проход, дублировать зависимость без экрана не нужно.
