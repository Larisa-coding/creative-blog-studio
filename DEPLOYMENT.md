# Публикация

Сборка статическая. Подойдёт любой хостинг, который отдаёт `dist` и для неизвестных путей возвращает `index.html`.

```bash
npm ci
npm run build
```

Каталог для загрузки: `dist`.

## Адреса

По умолчанию база `/`. Если сайт лежит в подкаталоге, задайте перед сборкой:

```bash
VITE_BASE=/studio/ npm run build
```

Пример есть в `.env.example`.

## Fallback

- Netlify и похожие: `public/_redirects` копируется в `dist`.
- Vercel: `vercel.json` в корне.
- nginx:

```nginx
location / {
  try_files $uri $uri/ /index.html;
}
```

## Кэш

Service worker кэширует оболочку: HTML, JS, CSS, шрифты оболочки. Файлы крупнее 3 МБ в precache не входят. Видео пользователя и модели Whisper в precache не кладутся. Модель остаётся в Cache Storage браузера после первой загрузки.

Для обновления достаточно выложить новый `dist`. Открытая вкладка покажет «Доступна новая версия».

## Заголовки

COOP и COEP не включены. SharedArrayBuffer для этого продукта не нужен. FFmpeg.wasm не используется.

## Секреты

Не добавляйте токены Hugging Face в клиент: модели качаются публично.

Токен Cloudflare и Account ID вписываются в `cloudflare/keys.txt`. Этот файл не коммитится. Для `wrangler dev` он копируется в `.dev.vars`. После публикации те же значения записываются секретами Worker. Их нельзя класть в `.env`, в переменные `VITE_` и в код React. Пошаговая настройка — в README, раздел «Workers AI».
