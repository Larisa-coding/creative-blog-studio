# Лицензии

Коммерческое использование перечисленных библиотек разрешено их лицензиями. Mediabunny распространяется по MPL-2.0: мы подключаем немодифицированный пакет. Если исходники Mediabunny будут изменены, изменения этих файлов нужно публиковать.

Платных SDK и ключей в репозитории нет.

## Код

| Компонент | Лицензия |
| --- | --- |
| React, React DOM, React Router | MIT |
| Vite, @vitejs/plugin-react | MIT |
| TypeScript | Apache-2.0 |
| Tailwind CSS | MIT |
| Zustand | MIT |
| Zod | MIT |
| Dexie | Apache-2.0 |
| Konva, React Konva | MIT |
| Mediabunny | MPL-2.0 |
| Comlink | Apache-2.0 |
| JSZip | MIT |
| Motion | MIT |
| Lucide React | ISC |
| Sonner | MIT |
| React Dropzone | MIT |
| Culori | MIT |
| @huggingface/transformers | Apache-2.0 |
| onnxruntime-web | MIT, транзитивно |
| vite-plugin-pwa, Workbox | MIT |
| Vitest, Playwright | MIT и Apache-2.0 |
| ESLint, Prettier | MIT |
| @fontsource packages | MIT для CSS, шрифты отдельно |

## Шрифты

В редакторе: Unbounded, Russo One, Oswald, Yeseva One, Playfair Display, Cormorant Garamond, Poiret One, Philosopher, Manrope, Literata, PT Serif, IBM Plex Sans, Nunito, Montserrat, Exo 2, Comfortaa, JetBrains Mono, IBM Plex Mono, Marck Script, Caveat.

Оболочка грузит Unbounded, Manrope, Literata и JetBrains Mono сразу. Остальные подключаются, когда шаблон или пользователь выбирает гарнитуру.

Все эти семейства стоят через Fontsource и выпущены под SIL Open Font License 1.1. OFL разрешает коммерческое использование. Название шрифта нельзя ставить в название продукта. Подключаются кириллические и латинские срезы Fontsource. Пользовательский TTF или OTF проверяется по cmap. Для WOFF и WOFF2 проверка глифов не читается, интерфейс просит подтверждение.

## Модели

`Xenova/whisper-tiny` и `Xenova/whisper-base` — конверсии весов OpenAI Whisper. Веса Whisper опубликованы под MIT. Модель не лежит в репозитории. Браузер скачивает её с Hugging Face, когда пользователь нажимает распознавание, и кладёт в Cache Storage.

## Графика и звук

Иконки PWA нарисованы скриптом `scripts/make-icons.mjs`. Шаблоны каруселей и графические вставки — процедурный код этого репозитория. Тестовый ролик `e2e/fixtures/speech-gap.mp4` сгенерирован FFmpeg из `testsrc` и тона, чужих кадров в нём нет. Музыки в поставке нет. Загруженная пользователем музыка остаётся его ответственностью.
