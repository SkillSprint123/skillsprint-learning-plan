# SkillSprint · План подготовки

Отдельный React + TypeScript + Vite nano-проект для раздела `learning-plan`. контракт v1,
самостоятельный запуск, сборка для SystemJS/BroJS и проверки жизненного цикла.
Экран и API плана пока не реализованы.

## Локальная работа

Нужны Node.js `22.16.x` и npm `10.9.2`.

```sh
npm ci
npm run dev
```

Dev-страница открывается на `http://localhost:5176`.

```sh
npm run check          # формат, ESLint, TypeScript, Jest и покрытие
npm run build          # standalone build + dist/index.js для nano
npm run check:module   # загрузка сборки через SystemJS и mount/unmount
npm run verify         # все проверки и сборка модуля
```

## Контракт и подключение

`src/index.tsx` экспортирует `contractVersion = 1` и
`mount(element, context)`. Модуль проверяет контейнер и контекст через
`@skillsprint/contracts`, создаёт отдельную область в переданном DOM-контейнере
и возвращает идемпотентный `unmount()`.

Production entry: `dist/index.js` в формате `System.register`, готовый для
загрузчика BroJS. Пакет `@skillsprint/contracts@1.0.0` хранится в `vendor/`,
поэтому `npm ci` не зависит от соседнего проекта.

Для локального просмотра внутри оболочки сначала выполните `npm run verify`,
затем запустите preview и корень SkillSprint:

```sh
npm run preview
```

В PowerShell из каталога корня SkillSprint задайте URL модуля и запустите оболочку:

```powershell
$env:LEARNING_PLAN_URL = 'http://localhost:5176/index.js'
npm start
```

При настройке GitHub/Jenkins используйте `npm ci` и `npm run verify`.
Remote Git URL и deploy credentials задаются владельцем репозитория и сюда не
зашиваются.
