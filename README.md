# Creative Studio

Локальная студия для каруселей и коротких вертикальных роликов. Обработка фото и видео идёт в браузере. Проекты лежат в IndexedDB на устройстве.

## Что уже работает

- Главная с двумя студиями, архив проектов, настройки и страница приватности.
- Carousel Studio: мастер, разбиение текста, 30 редактируемых шаблонов, холст Konva, экспорт PNG, JPG, PDF и ZIP.
- Reels Studio: проверка файла, монтажный план по энергии речи, превью нарезки, цветокор, субтитры, экспорт MP4 или WebM через Mediabunny и WebCodecs.
- Локальное распознавание речи подключается только по кнопке и качает модель Whisper в браузер.
- PWA: manifest и service worker появляются в production-сборке.

Ограничения перечислены в [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md). Не описанные там функции не считаются готовыми.

## Требования

- Node.js 22 или новее. В этой среде проверена версия 22.23.5. Node 24 LTS тоже подходит.
- Современный Chromium для экспорта видео. Без WebCodecs ролик можно спланировать, но файл не соберётся.

## Запуск

```bash
npm install
npm run dev
```

Приложение открывается на `http://127.0.0.1:5173`.

```bash
npm run build
npm run preview
```

Сборка пишет каталог `dist`.

## Проверки

```bash
npm run typecheck
npm run lint
npm test
npm run test:e2e
```

E2E ставит браузер один раз: `npx playwright install chromium`.

## Workers AI

Токен не лежит в GitHub и не попадает в сайт. Приватный репозиторий это не заменяет: секрет в коммите остаётся в истории, а секрет в коде сайта виден каждому, кто открыл страницу.

На GitHub есть только пустой образец `cloudflare.local.example`. Свой файл создаётся локально:

```bash
npm run worker:init
```

В корне проекта появится `cloudflare.local`. Открой его в редакторе и впиши две строки:

```
CF_API_TOKEN=токен_из_cloudflare
CF_ACCOUNT_ID=account_id_из_cloudflare
```

Сохрани. В чат и в GitHub этот файл не клади.

Локальный запуск и проверка:

```bash
npm run worker:dev
```

В другом терминале:

```bash
curl -s http://127.0.0.1:8787/api/ai/health
curl -s http://127.0.0.1:8787/api/ai/status
```

`health` показывает только `token: true` и `account: true`, без значений. `status` делает настоящий запрос к Workers AI.

Публикация — отдельный вход Wrangler, не этот API Token:

```bash
npx wrangler login
npx wrangler secret put CF_API_TOKEN
npx wrangler secret put CF_ACCOUNT_ID
npx wrangler deploy
```

Перед `deploy` замени `CF_ALLOWED_ORIGIN` в `wrangler.jsonc` на адрес студии. Пока редактор не вызывает генерацию, публиковать Worker не обязательно: открытый адрес тратит общий дневной запас.

## Документы

- [ARCHITECTURE.md](ARCHITECTURE.md)
- [DEVELOPMENT_PLAN.md](DEVELOPMENT_PLAN.md)
- [TECHNOLOGIES.md](TECHNOLOGIES.md)
- [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md)
- [USER_GUIDE.md](USER_GUIDE.md)
- [DEPLOYMENT.md](DEPLOYMENT.md)
- [TEST_REPORT.md](TEST_REPORT.md)
- [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md)
