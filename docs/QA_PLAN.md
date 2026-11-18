# План работ TesseraDesk (QA, безопасность, локализация, дизайн)

Состояние на момент создания файла. Статусы обновляются по мере работы. Проверки: `tsc -b`, `npm test`, `npm run build`, `npm run lint` проходят (0 ошибок и 0 предупреждений в `eslint`).

Обозначения: [x] сделано, [ ] осталось, ⏳ сделано и покрыто автотестами, но нужна ручная проверка.

---

## Часть A. Основной план (делается первым)

### Уже сделано
- [x] ⏳ Калькулятор: курсор при запятых, `cos`/`cbrt`/`acos`, `1e-7`, шум `0.1+0.2`, `0/0`, Backspace через запятую, устаревшие замыкания, `x²` и `+` на нуле
- [x] ⏳ Напоминания: срабатывают на любой вкладке (`ReminderScheduler`), актуальные настройки, защита от битого JSON, не больше 5 окон за раз, `backgroundThrottling: false`
- [x] ⏳ Маршрутизация: плагин с `calc`, `notes` и т.п. в id больше не перехватывается (`utils/route.ts`)
- [x] Хуки после ранних `return` в `App.tsx`
- [x] Раннер `flowdesk-runner` (тесты, сборка, типы, линт)
- [x] Antigravity: `model` и `${afterSanitize}` в SuperHumanizer, `electron/**/*.ts` в `tsconfig.node.json`, 5 утечек подписок, `minSize ≤ defaultSize`

### Порядок работ
1. ✅ **Быстро и чисто:** хуки в `SettingsToolsTab`, перевод строк в нём (готово: типы, тесты, сборка проходят)
2. ✅ **Безопасность:** `plugin://` и `media://` (готово: ограничение папкой и типами файлов, MIME, защита в `pluginManager`). Ручная проверка в Редакторе плагинов и со своим звуком ждёт
3. ✅ **Бэкап:** готово (`utils/backup.ts`): полный список ключей, ключ Gemini не в файле, проверка при импорте, откат при нехватке места, полный перезапуск после восстановления, честный отказ в диалоге сохранения. Ручная проверка «экспорт, удалить данные, импорт» ждёт
4. ✅ **Секундомер, MiniTimer, сброс при смене вкладки:** готово (`utils/clocks.ts`: время по часам и по конечной метке; секундомер и калькулятор не размонтируются; главная область не размонтируется в компактном режиме). Ручная проверка ждёт
5. ✅ **Tasks, Notes, локальные звуки (+ Задача 0 и Задача 5d):** готово (`utils/storage.ts`, `utils/sanitizeHtml.ts`, `utils/sounds.ts`, `.gitattributes`; Tasks без гонки в `StrictMode` + редактирование + синхронизация окон; Notes с санитизацией HTML от XSS, debounce 500мс + обработка квоты, тёмный цвет на выделении, иконки и палитра; офлайн-звуки Web Audio API без `mixkit.co`; предупреждение о напоминании в прошлом). Ручная проверка в Electron ждёт
6. ✅ **CI и линтер пачками:** готово (`.github/workflows/ci.yml` под Windows, `noUnusedLocals`/`noUnusedParameters` в `tsconfig.node.json`, `eslint` 0 ошибок и 0 предупреждений без `any` / пустых `catch` / `@ts-ignore`, preload `codeSplitting: false`, `App.test.tsx` без `act(...)`)
7. ✅ **Второй проход по непроверенным инструментам и SuperHumanizer:** части 7a (`SuperHumanizer`) и 7b (`Converter`, `PeriodicTable`, `Formulas`, `Integrals`, `Graphs`, `WorldClock`, `Numismatics`, `DevTools`, `AutoClicker`, `HumanTyper`, `ImageEditor`, поток скриншотов, `Onboarding`, `SettingsDLCTab`) выполнены и покрыты автотестами
8. ✅ **Карта проекта** ([PROJECT_MAP.md](../PROJECT_MAP.md))

### Остальные пункты из первого чек-листа
- [x] ⏳ Напоминание в прошлом срабатывает без предупреждения (`Reminders.tsx` + `modal.confirm`)
- [x] DEG-режим: `sin(180)` и `cos(90)` дают `0`, `tan(90)` даёт `Error` (`calcHelpers.ts` + тесты)
- [x] Двойной клик по кнопкам шапки игнорируется; быстрые клики по кнопке «мини» во время анимации игнорируются (`App.tsx`)
- [x] Мёртвый код: ~~`itemCount` в `App.tsx`~~ (удалён), ~~`window.React` в `main.tsx`~~ (удалён), ~~`noUnusedLocals: false`~~ (`tsconfig.node.json`: `true`)
- [x] Ошибка плагина показывает понятное локализованное сообщение (`PluginShell.tsx`: `pluginLoadError`)
- [x] «Бэкап сохранён» показывается, даже если диалог закрыли (закрыто в шаге 3)
- [x] Защита от тяжёлых выражений в `mathjs` (длина > 200, диапазон `:`, факториалы > 170, цепные/огромные степени в `calcHelpers.ts`); ~~`Tasks` без редактирования, `Enter` без `isComposing`~~ (закрыто в 5a)
- [x] Ленивая загрузка тяжёлых DLC/редактора через `React.lazy` + `Suspense` (`App.tsx`: главный чанк уменьшен с ~2.8 МБ до ~1.03 МБ + 14 ленивых чанков)
- [x] `npm audit --omit=dev`: 0 уязвимостей (обновлены `adm-zip`, `mathjs`, `electron-updater`, `builder-util-runtime`, `js-yaml`)
- [x] ~~Предупреждение `act(...)` в `App.test.tsx`~~ (исправлено), ~~`triple-slash` в `tests/setup.ts`~~ (удалены все `/// <reference>`), ~~устаревший `inlineDynamicImports`~~ (переведён на `codeSplitting: false`)
- [ ] Ручной смоук-тест перед релизом: `6889` в калькуляторе, напоминание на +1 минуту на другой вкладке, плагин с `calc` в id, предпросмотр скриншота в релизной сборке

### Найдено при работе над шагом 4 (сделано вместе с ним)
- [x] `MiniTimer`: поле ввода теряло фокус после каждой цифры (`TimeInput` объявлялся внутри компонента)
- [x] Уход в компактный режим размонтировал главную область и молча убивал идущий таймер
- [x] Калькулятор в памяти не перехватывает клавиши других полей (включая contenteditable) и Ctrl+C; оператор на нулевом экране не зависит от каретки
- [x] Русские строки в `MiniTimer` переведены (часть Л2)

### Найдено при работе над шагами 1–3 (сделано в Batch 1–3)
- [x] `get-plugins`: поле `main` из манифеста проверяется через `isSafePluginSubpath` + `fs.existsSync` уже при чтении списка (`pluginManager.ts`)
- [x] `media://`: выдаются только файлы, реально выбранные пользователем через `select-file`, с сохранением списка в `allowed-media.json` (`pathGuards.ts`, `systemHandlers.ts`, `main.ts`)
- [x] В `PluginShell.tsx` (`srcDoc`) добавлен строгий CSP-мета-тег с `connect-src 'none'` (`tests/components/PluginShell.test.tsx`)
- [x] Заметка `tesseradesk-note-html` очищается через allowlist-санитайзер (`sanitizeHtml.ts`) при загрузке, вставке и восстановлении из бэкапа (`Notes.tsx`)
- [x] Временный файл `tests/zz-scan.tmp.test.ts` удалён

### SuperHumanizer
- [x] ⏳ Показывать пользователю `usedModel` и `usedWebSearch` (и бейдж `fallbackUsed` в интерфейсе + `tests/superHumanizer.test.ts`)
- [x] ⏳ Различать ошибки 401/403 (`INVALID_KEY` — сразу останавливаться), 429 (`QUOTA_EXCEEDED`), таймаут (`TIMEOUT`), 404 и 503 (`MODEL_UNAVAILABLE` — следующая модель) вместо перебора на любой сбой
- [x] ⏳ Мелочи: отменяемый таймаут через `AbortController` + `clearTimeout`, удалена `lastError`, самокритика получает активную модель Pass 1, логируются автозамены старых названий моделей и переключения fallback
- [x] Провено по документации Gemini: для `gemini-3.6-flash` (и линейки Gemini 3 Flash) пользовательские `temperature` и `top_p` устарели/игнорируются в пользу внутреннего режима по умолчанию — задокументировано и пропущено в `buildGenerateConfig` для `gemini-3*-flash*`

### Второй проход по непроверенным инструментам (закрыто в Batch 3)
- [x] `Converter`, `PeriodicTable`, `Graphs`, `Formulas`, `Integrals`, `WorldClock`, `DevTools`, `Numismatics`, `HumanTyper`, `AutoClicker`, `ImageEditor`, поток скриншотов (`ScreenshotSelect`, `ScreenshotPreview`), `Onboarding`, `SettingsDLCTab` — аудит, исправления, утечки таймеров/подписок, валидация `localStorage`, локализация и автотесты (`tests/calcHelpers.test.ts`, `tests/mathSciTools.test.tsx`, `tests/devtoolsAuto.test.tsx`, `tests/pathGuards.test.ts`, `tests/components/Settings.test.tsx`, `tests/components/PluginShell.test.tsx`)

---

## Часть B. Локализация и дизайн (делается после части A)

Данные для локализации собирает тест `tests/i18n.audit.test.ts`; отчёт лежит в `node_modules/.cache/i18n-audit.txt`.

### Локализация (ru/en)
Словарь синхронизирован (`660` ключей `en`, `660` ключей `ru`, пропусков и расхождений плейсхолдеров нет; строгая проверка в `tests/i18n.audit.test.ts`).
- [x] **Л1.** Ключи, которых не было в словаре (`min`, `import`, `export`, `devTools`, `glassmorphism` и др.): добавлены в оба словаря, убраны приведения типов (`as any` / `as TranslationKey`)
- [x] **Л2.** Русский без английского варианта в UI-компонентах: переведены подсказки шапки `App.tsx`, `MiniTimer`, `SettingsToolsTab`, `SettingsAboutTab`, `SuperHumanizer`, `ImageEditor`, `ScreenshotSelect`, `NotificationPopup`, `Sidebar`, `InfoButton`, `Graphs` (данные элементов, шаги `Onboarding` и таблицы единиц оставлены как структурированные данные)
- [x] **Л3.** Английский без русского в UI-компонентах: переведены `DevTools`, `Notes`, `Integrals`, `WorldClock`, `CreatorStudio`, `Sidebar`, `SettingsInterfaceTab` (названия 9 стилей и «App Style»), `SettingsHotkeysTab`, `SettingsSoundTab`
- [x] **Л4.** Строки основного процесса (`electron/`) локализованы: создан `electron/i18n.ts`, добавлен IPC `set-language` и обновление меню трея, переведены `kill-port`, уведомления о скриншоте/обновлении, диалог сохранения и ошибки `pluginManager`/`pathGuards`
- [x] **Л5.** Устаревшее и опечатки (закрыто в Batch 2–3): ~~Onboarding «v1.8.4»~~ (`CURRENT_VERSION`); ~~`SuperHumanizer.tsx:53` ставит `document.title = 'Tessera Desk — Заметки'`~~; ~~опечатка «Неметтал» в `PeriodicTable.tsx:16`~~; ~~«G-Solve Аналитика»~~
- [x] **Л6.** Мёртвые ключи и расхождения `en`/`ru` разобраны: полезные подключены, неиспользуемые удалены (`missingEn = 0`, `missingRu = 0`, кроме динамических `numismatics_*`)
- [x] **Л7.** Тернарники `language === 'ru' ? … : …` в UI-компонентах перенесены в словарь (`0` в 28 UI-файлах; остались 4 в шагах `Onboarding.tsx`)
- [x] **Л8.** Строгий тест в `tests/i18n.audit.test.ts`: проверяет `missingRu === []`, `missingEn === []`, `emptyVals === []`, `phMismatch === []`, `enCyr === []`, `usedMissing === []` и отсутствие кастов ключей
- [x] **Л9.** Продуктовое решение: для `ru` группировка разрядов пробелом (`6 889`), а запятая и точка принимаются как десятичный разделитель; для `en` сохранена запятая (`calcHelpers.ts`, `Calculator.tsx`)

### Дизайн и стили
- [x] **Д1.** Светлая и «мягкая» темы: введены токены `--hover-bg`, `--hover-bg-strong`, `--scrollbar-thumb`, `--scrollbar-thumb-hover`, `--placeholder-color` для всех тем
- [x] **Д2.** Контраст текста на акценте: добавлен `--on-accent` в CSS и авторасчёт яркости `getContrastOnAccent` в `SettingsContext.tsx` (включая пользовательский акцент)
- [x] **Д3.** `--text-muted` затемнён для читаемости в светлой (`#595959`) и «мягкой» (`#6b5e50`) темах
- [x] **Д4.** Формула `--bg-card` исправлена на `calc((var(--bg-opacity, ...) + 0.1) * 100%)`
- [x] **Д5.** Стрелка `<select>` исправлена: вместо `currentColor` задан светлый контур в тёмной теме (`#aaaaaa`) и тёмный (`#555555`) в светлой/мягкой
- [x] **Д6.** Заметки: выделенный цветом текст в тёмной теме нечитаем (исправлено в Batch 1: `#000000` на светлом выделении)
- [x] **Д7.** Заметки, мелочи: значки импорта и экспорта исправлены, палитра «последних цветов» инициализируется набором по умолчанию (Batch 1)
- [x] **Д8.** Порядок в `index.css`: удалены дубликаты блоков, добавлен `@keyframes scaleIn`, все 9 стилей (`glassmorphism`, `neumorphism`, `flat-design`, `midnight-oled`, `claymorphism`, `neo-brutalism`, `minimalist-monochrome`, `material-design`, `cyberpunk`) доступны в `SettingsInterfaceTab.tsx`, удалён неиспользуемый `src/App.css`
- [x] **Д9.** Добавлен класс `.selectable` (`user-select: text`) и подключён к полям результатов/вывода (`Calculator`, `DevTools`, `Integrals`, `Converter`, `Graphs`, `Formulas`, `SuperHumanizer`, `DonateModal`)
- [x] **Д10.** Доступность: добавлены локализованные `aria-label` на иконочные кнопки и `@media (prefers-reduced-motion: reduce)` для отключения анимаций
- [x] **Д11.** Семантические токены и общие классы: в `:root`, `light` и `soft` добавлены `--status-danger`/`-bg`, `--status-success`/`-bg`, `--status-warning`/`-bg`, `--radius-*`, `--space-*` и утилиты `.panel-header`, `.card-box`, `.text-danger`, `.text-success`, `.text-warning` (`MiniTimer.tsx`, `CreatorStudio.tsx`, `Integrals.tsx`, `Tasks.tsx`, `Reminders.tsx`)
- [ ] **Д12.** Скриншоты главных вкладок в светлой и «мягкой» темах и во всех стилях для визуального ревью

### Надёжность и безопасность (нашли при ревью интерфейса — закрыто в Part A)
- [x] **Н1.** `Notes`: импорт HTML и загрузка заметки через `innerHTML` очищаются по белому списку (`sanitizeHtml.ts`, Batch 1)
- [x] **Н2.** `Notes` с картинками: добавлены debounce 500мс, `try/catch` и предупреждение о переполнении (Batch 1)
- [x] **Н3.** `SettingsContext`: эффекты разнесены на 6 независимых `useEffect`, добавлена отписка у `onToggleGlobalShortcuts` и синхронизация `setAutoclickerConfig` (Batch 3)
