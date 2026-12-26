# Інструменти

[English](README.md) | [Українська](README.uk.md)

Кожен скрипт у цій теці: для чого він, як його запустити і що він лишає після себе. Запускайте їх із `game/` після `npm ci`. Початок
кожного скрипта повністю описує його параметри.

- **Браузер:** «так» означає Playwright із Chromium, який не є залежністю проєкту:
  `npm install --no-save playwright@1 && npx playwright install chromium`.
- **Збірка:** «так» означає спершу `npm run build`, бо скрипт читає або віддає `dist/`.
- `[...]` можна пропустити. Рівні — це список на кшталт `lite,medium,max`, стилі — `classic,comic`.
- Час кадрів у браузері без відеокарти нічого не каже про телефон.

Перед пушем `npm run verify` запускає збірку, тести, перевірки інваріантів, приватності й зображень та бюджети розміру. Йому не потрібен
браузер.

## Перевірки

Вони друкують свій результат, не пишуть файлів, якщо таблиця не каже іншого, і завершуються з кодом 1, коли щось не так.

| Скрипт | Призначення | Команда | Браузер | Збірка | Результат |
|---|---|---|---|---|---|
| `budget.mjs` | Ліміти розміру, текстур, сцени й пам'яті | `npm run budget [-- --static-only]`; також `--city lviv`, `--tier lite`, `--scene`, `--style comic`, `--dawn` | так, крім `--static-only` | так | консоль |
| `check-budget.mjs` | Те саме, але час кадрів лише як попередження | `npm run check:budget [-- --static-only]`, ті самі параметри | так, крім `--static-only` | так | консоль; підсумок на сторінці запуску CI |
| `check-webgl.mjs` | Помилки WebGL і пам'ять GPU, що лишається після забігу | `npm run check:webgl [-- tiers] [styles]` | так | так | консоль |
| `check-invariants.mjs` | Формулювання проєкту і симуляція без годинника й випадковості | `npm run check:invariants` | ні | ні | консоль |
| `check-privacy.mjs` | Адреси електронної пошти у файлах і комітах, імена в шляхах до файлів. Винятки: `check-privacy.allow.json` | `npm run check:privacy [-- --commits 50]` | ні | ні | консоль |
| `check-images.mjs` | Метадані й дублікати серед зображень у git. Винятки: `check-images.allow.json` | `npm run check:images` | ні | ні | консоль |
| `check-report.mjs` | Кількості тестів, указані в змінених звітах, проти справжнього запуску тестів | `npm run check:report [-- --base <ref>]` | ні | ні | консоль |
| `hitches.mjs` | Шейдерні програми, які вперше з'являються під час забігу | `node tools/hitches.mjs [tiers] [styles] [seconds]` | так | так | консоль |
| `pause.mjs` | Пауза, початок заново і вихід із забігу | `node tools/pause.mjs [folder]` | так | так | консоль; два знімки, якщо вказано теку |
| `menu.mjs` | Меню у двох рушіях браузера | `node tools/menu.mjs [folder]` | так, і WebKit | так | консоль; знімки, якщо вказано теку |
| `menu-challenge.mjs` | Екран виклику в меню на телефоні | `node tools/menu-challenge.mjs [folder]` | так | так | консоль; знімки, якщо вказано теку |
| `offline.mjs` | Повторні відвідування без мережі й оновлення сайту | `node tools/offline.mjs lite` | так | ні, він робить свої дві сам | консоль; збірки в тимчасовій теці |
| `pixel-probe.mjs` | Декодування зображення, піксель за пікселем | `node tools/pixel-probe.mjs` або `node tools/pixel-probe.mjs frame <file.jpg> [tier]` для одного фіксованого кадру забігу | так | так | консоль; названий файл із `frame` |

`offline.mjs` на `medium`, своєму типовому рівні, часто зупиняється на кроці оновлення: воркер, за яким стежить тестовий браузер, не завжди передає керування.
У тому самому браузері без Playwright оновлення пройшло в 3 з 3 спроб (2026-12-26).

## Вимірювання

| Скрипт | Призначення | Команда | Браузер | Збірка | Результат |
|---|---|---|---|---|---|
| `balance.mjs` | Забіги ботів: удари, готівка й спіймання набору маршрутів | `npm run balance -- --curve city-26`, `-- --roles city-26` або без параметрів для фіксованої вибірки | ні | ні | консоль |
| `bench.mjs` | Бенчмарк `?bench=1` на Lite і Max | `node tools/bench.mjs` | так | так | консоль, один рядок JSON на рівень |
| `sfx-render.mjs` | Піковий рівень і тривалість кожного звукового ефекту | `node tools/sfx-render.mjs` | так | ні | консоль |
| `street-cost.mjs` | Читання текстур і арифметика в шейдерах вулиці | `node tools/street-cost.mjs` (Linux, потребує `cpp`) | так | ні | консоль |

## Знімки

| Скрипт | Призначення | Команда | Браузер | Збірка | Результат |
|---|---|---|---|---|---|
| `shots.mjs` | Знімки екрана гри в розмірах телефона й комп'ютера | `npm run shots -- <folder> [tiers] [mode]` | так | так | файли JPEG у теці, типово `docs/v3/` |
| `cast/shots.mjs` | Люди гри поруч, на сторінці `cast/index.html`, яку малює `cast/preview.ts` | `node tools/cast/shots.mjs <folder>` | так | ні | файли JPEG у теці, типово `docs/v2/` |
| `cast/game-shots.mjs` | Кожен офіцер, бабуся й жінка забігу на Medium: позаду втікача, в орбіті, під час удару | `node tools/cast/game-shots.mjs <folder>` | так | так | десять файлів JPEG у теці, яку треба назвати |
| `cast/far-shots.mjs` | Чотири офіцери забігу з відстані від 44 м до 7 м, у тих самих місцях на кожній збірці | `node tools/cast/far-shots.mjs <folder> [tiers] [styles]` | так | так | файли PNG у теці, яку треба назвати |

Завжди називайте теку для знімків: типові теки перезаписують картинки старих звітів. Режими `shots.mjs` знімають кожен один сюжет,
наприклад `style` для обох стилів або `lviv` для Львова; їх описано на початку скрипта.

## Створення матеріалів

Вони пишуть у дерево джерел, тож перегляньте diff перед комітом. Джерела й ліцензії — в [`ASSETS.md`](../ASSETS.md).

| Скрипт | Призначення | Команда | Браузер | Результат |
|---|---|---|---|---|
| `make-assets.mjs` | Текстури вулиць і персонажів | `npm run assets [-- --preview <folder>]` | так | `src/skins/assets/` |
| `make-lviv.mjs` | Текстури вулиць Львова | `node tools/make-lviv.mjs [--preview <folder>]` | так | `src/skins/assets/` |
| `make-cast.mjs` | Тканини офіцерів і перехожих; частина `make-assets.mjs` | `node tools/make-cast.mjs [--preview <folder>]` | ні | `src/skins/assets/` |
| `make-courtyard.mjs` | Аркуш двору; частина `make-assets.mjs` | `node tools/make-courtyard.mjs` | ні | `src/skins/assets/` |
| `make-humans.mjs` | Моделі втікача й квача та дві фігури для сторінки перегляду | `MH_SRC=<folder> node tools/make-humans.mjs [name ...]`; сам `--medium` робить менші атласи без джерел | ні | `src/visual/humans/` |
| `make-people.mjs` | Моделі людей на шляху | `RB_SRC=<folder> node tools/make-people.mjs` | ні | `src/visual/people/` |
| `make-people-far.mjs` | Віддалені фігури офіцерів і солдатів, зроблені з ближніх; частина `make-people.mjs` | `node tools/make-people-far.mjs` | ні | `src/visual/people/people.bin` |
| `make-icons.mjs` | Іконки головного екрана | `node tools/make-icons.mjs [--preview <file.png>]` | ні | `public/` |

## Частини інших скриптів

Самі по собі не запускаються.

| Файл | Використовується в |
|---|---|
| `play.mjs` | знімки й перевірки: відкриває меню і починає забіг |
| `offline-worker.mjs`, `offline-worker.d.mts` | `vite.config.ts`: записує `dist/sw.js` при кожній збірці |
| `make-humans-bake.mjs` | `make-humans.mjs` |
| `paint/core.js`, `paint/street.js`, `paint/people.js`, `paint/lviv.js` | `make-assets.mjs` і `make-lviv.mjs`: малювальники |
