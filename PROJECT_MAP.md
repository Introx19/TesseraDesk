# Карта проекта TesseraDesk

Актуально для **v1.9.4** (`d:\Yarik\Antigravity projects\flowdesk`).
Настольный пакет утилит для Windows на **Electron + React + TypeScript + Vite**: продуктивность, математика и наука, захват/редактирование скриншотов, автоматизация ввода, AI-обработка текста (Gemini) и песочница плагинов.

---

## 1. Стек и ключевые зависимости

- **Оболочка**: Electron `^41.1.1`, автообновление через `electron-updater` (`^6.8.3`).
- **UI**: React `19.2.4`, TypeScript `~5.9.3`, Lucide Icons (`lucide-react`), CSS-токены (`src/index.css`).
- **Сборка и тесты**: Vite `8.0.1` (`vite-plugin-electron`), Vitest `5.0.1` (`jsdom`), Testing Library, ESLint `9.39.4`.
- **Математика и наука**: `mathjs` (`^15.1.1`), `nerdamer` (`1.1.13`), `katex` (`0.18.7`).
- **Графика и OCR**: `fabric` (`7.4.0`), `tesseract.js` (`7.0.0`).
- **Автоматизация и прочее**: `robotjs` (`0.9.1`, ленивая загрузка в DLC-модулях), `koffi` (`^3.5.0`, лениво загружается только для режима живых обоев на Windows), `@google/genai` (`^2.19.0`), `adm-zip` (`^0.6.0`), `countries-and-timezones` (`^3.9.0`).

---

## 2. Структура проекта

```text
flowdesk/
├── electron/                        # Основной процесс Electron и preload-мост
│   ├── main.ts                      # Точка входа Electron: single-instance lock, протоколы media:// и plugin://, session-end / cleanupBeforeExit (однократная очистка хоткеев, автокликера/HumanTyper, обоев и трея)
│   ├── preload.ts                   # contextBridge (window.electronAPI) — единый безопасный мост renderer <-> main
│   ├── i18n.ts                      # Локализация основного процесса (en/ru) и функция et() для трея, диалогов, уведомлений и ошибок
│   └── modules/
│       ├── state.ts                 # Разделяемое состояние окон (mainWindow, toolWindows, previewWindows, notifDataMap, typerState)
│       ├── windowManager.ts         # Создание главного окна (ограничение по workArea, backgroundThrottling: false), откреплённых окон (openToolWin), ресайз/мини-режим/F11 fullscreen
│       ├── screenshotManager.ts     # Захват экрана, Win32 GDI мультимониторный захват, область выделения (#/screenshot-select), предпросмотр (#/preview, minSize 500×320), таймер задержки (#/screenshot-countdown), передача в ImageEditor
│       ├── win32Capture.ts          # Нативный Win32 GDI BitBlt/GetDIBits захват виртуального рабочего стола и отключение DWM-анимаций оверлеев (DWMWA_TRANSITIONS_FORCEDISABLED) через ленивый koffi
│       ├── systemHandlers.ts        # Системный трей (выход через app.quit), диалоги select-file/select-folder, kill-port, буфер обмена/Paint, уведомления, автозапуск, версия из package.json
│       ├── updater.ts               # Проверка/загрузка/установка обновлений через electron-updater
│       ├── humanTyper.ts            # Фоновый ввод текста через ленивый robotjs (строгий dead-code gating, WPM, паузы, опечатки, enterMode, защита от гонок)
│       ├── autoclicker.ts           # Автокликер мыши/клавиатуры через ленивый robotjs и глобальные хоткеи (строгий dead-code gating, защита от гонок)
│       ├── superHumanizer.ts        # IPC analyze-text / humanize-text: цепочка моделей Gemini, таймауты (AbortController), классификация ошибок
│       ├── pluginManager.ts         # Работа с <userData>/plugins: get-plugins, install-plugin (RSA-проверка zip), GitHub DLC Store (fetch-dlc-catalog, install-dlc-from-url с проверкой SHA-256 и RSA), uninstall-plugin, рассылка plugins-changed
│       ├── wallpaperManager.ts      # Режим живых обоев (Progman WS_CHILD через ленивый koffi, MonitorFromRect/GetMonitorInfoW, display-added/removed/metrics-changed, строгий dead-code до активации)
│       └── pathGuards.ts            # Проверки путей и безопасности: plugin:// (isInside, mime, getPluginResponseHeaders), allowed-media.json для media://, zip/upload-валидация
├── src/
│   ├── main.tsx                     # Точка входа React (SettingsProvider, ModalProvider, App)
│   ├── App.tsx                      # Маршрутизатор по hash, WallpaperHost (#/wallpaper), шапка окна, компактный/мини-режим, постоянные вкладки + CommandPalette (Ctrl+K) + React.lazy DLC
│   ├── index.css                    # 6 стилей оформления, токены светлой/тёмной/мягкой тем, --bg-modal, --status-info, --on-accent, :focus-visible, .selectable и prefers-reduced-motion
│   ├── assets/
│   │   └── sounds/                  # Встроенные чистые стерео WAV-ассеты уведомлений: bell.wav, digital.wav
│   ├── config/
│   │   └── toolsRegistry.ts         # Реестр всех инструментов (id, ключи локализации, defaultSize, minSize, isUtility)
│   ├── contexts/
│   │   ├── SettingsContext.tsx      # Состояние настроек, меж-оконная синхронизация через storage, гейтинг глобальных IPC главным окном, применение CSS-тем/--on-accent
│   │   └── ModalContext.tsx         # Кастомные модальные окна (alert/confirm) вместо системных
│   ├── hooks/
│   │   └── useWindowSize.ts         # Брейкпоинты размера окна (isXs/isSm и т.д.) для адаптивной вёрстки
│   ├── i18n/
│   │   └── texts.ts                 # Словарь переводов en/ru и функция t(lang, key)
│   ├── types/
│   │   └── global.d.ts              # Типы ElectronAPI и глобальных интерфейсов
│   ├── utils/                       # Чистая бизнес-логика (покрыта unit-тестами без DOM/Electron)
│   │   ├── backup.ts                # Экспорт/импорт резервных копий (v2, фильтрация секретов, откат при квоте)
│   │   ├── calcHelpers.ts           # Безопасное вычисление выражений mathjs (DEG/RAD, DoS-ограничения, форматирование разрядов и каретки)
│   │   ├── clocks.ts                # Логика таймеров/секундомера по timestamp (clock-accurate)
│   │   ├── externalUrl.ts           # Проверка безопасных внешних ссылок (http:/https:)
│   │   ├── gifEncoder.ts            # Лёгкий чистый TS GIF89a-энкодер (RGB555 Median Cut + LZW) для DLC Video to GIF
│   │   ├── pluginUrl.ts             # Построение и экранирование URL для plugin://
│   │   ├── reminderStore.ts         # Чтение/валидация напоминаний и лимит до 5 окон уведомлений
│   │   ├── route.ts                 # Точный разбор location.hash (parseRoute, isPreviewRoute, getPluginIdFromRoute)
│   │   ├── sanitizeHtml.ts          # Очистка HTML заметок по белому списку тегов и атрибутов (защита от XSS)
│   │   ├── saveFile.ts              # Помощник сохранения файлов
│   │   ├── sounds.ts                # Локальные стерео WAV-звуки + Web Audio API fallback + защита от наложения при быстрых кликах
│   │   ├── storage.ts               # Потокобезопасное чтение/запись и валидация localStorage (StrictMode + кросс-оконная синхронизация)
│   │   └── whatsNew.ts              # Текущая версия CURRENT_VERSION ('1.9.4') и логика показа окна обновлений
│   └── components/
│       ├── Stopwatch.tsx, MiniTimer.tsx, Calculator.tsx, Tasks.tsx, Notes.tsx, Reminders.tsx, ReminderScheduler.tsx
│       ├── CommandPalette.tsx, Sidebar.tsx, Library.tsx, Onboarding.tsx, NotificationPopup.tsx, SplashAnimation.tsx, UpdateNotification.tsx, WhatsNewModal.tsx, InfoButton.tsx, DonateModal.tsx, ToolWindowShell.tsx
│       ├── ScreenshotSelect.tsx, ScreenshotPreview.tsx, ImageEditor.tsx (v1.1.0: Crop, PNG/JPG/WEBP)
│       ├── ui/                      # Переиспользуемые UI-компоненты: DatePicker.tsx, Dropdown.tsx
│       ├── Settings.tsx             # Контейнер настроек + tabs: SettingsToolsTab, SettingsInterfaceTab, SettingsHotkeysTab, SettingsSoundTab, SettingsDLCTab (GitHub DLC Store, обои), SettingsDataTab, SettingsAboutTab (выход из секретного режима)
│       └── dlc/                     # Лениво загружаемые (React.lazy) модули: Graphs, Integrals, Converter, PeriodicTable, Formulas, WorldClock, Numismatics, DevTools, AutoClicker, HumanTyper, SuperHumanizer, CreatorStudio, VideoToGif, PluginShell
├── build/ & public/                 # Иконки приложения (build/icon.ico, build/icon.png, public/icon.png, public/favicon.svg)
├── tests/                           # 56 тестовых файлов Vitest (597 тестов: unit + component + i18n/CSS audit)
├── docs/                            # QA_PLAN.md и HANDOFF_FOR_ANTIGRAVITY.md
├── .github/workflows/ci.yml         # CI на windows-latest (Node 22): tsc, test, build, lint
└── vite.config.ts                   # Конфигурация Vite + React + Electron (manualChunks: vendor-react/ui/math/fabric, preload как CJS)
```

---

## 3. Архитектура окон и маршрутизация (`src/App.tsx` + `src/utils/route.ts`)

Все окна загружают один и тот же `index.html`, но различаются по `location.hash` (разбирается строго через `parseRoute(hash)` — без `.includes()`, чтобы id вида `plugin-com.me.calc` не конфликтовал со встроенными инструментами):

| Маршрут (`hash`) | Назначение | Ключевые особенности |
| --- | --- | --- |
| `""` или `"#/"` | Главное окно | `backgroundThrottling: false`. Постоянно смонтированы: `ReminderScheduler`, `Calculator`, `Stopwatch`, `MiniTimer` (не размонтируются при смене вкладок и в компактном режиме). Тяжёлые DLC/редактор загружаются через `React.lazy`. |
| `"#/notification"` | Всплывающее окно напоминания | `NotificationPopup` запрашивает данные через `requestNotificationData()`. |
| `"#/screenshot-select"` | Оверлей выделения области | `ScreenshotSelect` получает фон одного или всех мониторов (`onScreenshotData` / `onScreenshotDisplays`), лупа с HEX-пипеткой, подгоняемая рамка и быстрые действия. |
| `"#/screenshot-countdown"` | Плавающий таймер отсчёта | `ScreenshotCountdown` показывает обратный отсчёт перед захватом экрана с кнопкой отмены. |
| `"#/preview"` / `"#/screenshot-preview"` | Предпросмотр скриншота | `ScreenshotPreview`: маркер/стрелка/прямоугольник/блюр, Undo/Redo, обрезка, OCR, закрепление окна поверх всех и переход в `ImageEditor`. |
| `"#/image-editor"` | Полноэкранный редактор на `fabric` | Максимизированное окно `ImageEditor`, `transparent: false`. |
| `"#/library"`, `"#/<toolId>"` | Откреплённое окно инструмента | Оборачивается в `ToolWindowShell` (поддерживает `F11` fullscreen), размеры берутся из `TOOLS_REGISTRY`. |
| `"#/plugin-<id>"` | Окно стороннего плагина | `PluginShell` рендерит песочницу `<iframe sandbox="allow-scripts">` с CSP; поддерживает `edgeToEdge` и `F11` fullscreen. |
| `"#/wallpaper"` | Живые обои (секретный DLC) | `WallpaperHost`: интерактивный хост Библиотеки и инструментов/DLC на выбранном мониторе с кнопкой возврата `← Библиотека` и автовосстановлением при запуске. |

---

## 4. Безопасность и пользовательские протоколы

1. **`plugin://`** ([electron/main.ts](file:///d:/Yarik/Antigravity%20projects/flowdesk/electron/main.ts), [pluginManager.ts](file:///d:/Yarik/Antigravity%20projects/flowdesk/electron/modules/pluginManager.ts), [PluginShell.tsx](file:///d:/Yarik/Antigravity%20projects/flowdesk/src/components/dlc/PluginShell.tsx)):
   - `get-plugins` проверяет `manifest.main` через `isSafePluginSubpath` и `fs.existsSync`, отбрасывая пути с `..`.
   - Обработчик протокола делает `realpath`-проверку (`isInside(pluginsRoot, realFile)`), разрешает только белый список MIME-типов (`getPluginMime`), выдаёт `getPluginResponseHeaders` (`Access-Control-Allow-Origin: *` только для `image/*` WebGL-текстур) и ставит `X-Content-Type-Options: nosniff`.
   - Для **GitHub DLC Store** (`fetch-dlc-catalog`, `install-dlc-from-url`) действует allowlist доменов и редиректов (`Introx19/Tessera-Desk-dlc`), проверка `SHA-256` и RSA-подписи архива.
   - HTML-загрузчик в `PluginShell` включает `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' plugin:; style-src 'unsafe-inline' plugin:; img-src data: blob: plugin:; font-src data: plugin:; connect-src 'none';" />`.
2. **`media://`** ([electron/main.ts](file:///d:/Yarik/Antigravity%20projects/flowdesk/electron/main.ts), [systemHandlers.ts](file:///d:/Yarik/Antigravity%20projects/flowdesk/electron/modules/systemHandlers.ts), [pathGuards.ts](file:///d:/Yarik/Antigravity%20projects/flowdesk/electron/modules/pathGuards.ts)):
   - При выборе своего аудиофайла через `select-file` путь записывается в белый список (`<userData>/allowed-media.json`).
   - Протокол `media://` проверяет расширение и присутствие пути в `allowed-media.json` (`isAllowedMediaFileRequest(..., true)`), возвращая `403` на любые другие пути на диске.
3. **XSS и защита `Notes` / `eval` ([sanitizeHtml.ts](file:///d:/Yarik/Antigravity%20projects/flowdesk/src/utils/sanitizeHtml.ts), [calcHelpers.ts](file:///d:/Yarik/Antigravity%20projects/flowdesk/src/utils/calcHelpers.ts))**:
   - Весь HTML заметок проходит через DOMParser-санитайзер по белому списку (при загрузке, вставке, импорте `.html` и восстановлении из бэкапа).
   - `calcHelpers.evaluateMath` блокирует выражения длиннее `200` символов, оператор `:`, факториалы `> 170!`, цепные степени и степени `> 10000` до вызова `mathjs`.

---

## 5. Хранение данных (`localStorage` и `userData`)

Полный перечень ключей резервного копирования зафиксирован в [src/utils/backup.ts](file:///d:/Yarik/Antigravity%20projects/flowdesk/src/utils/backup.ts):

- **По префиксу `tesseradesk-`**:
  - `tesseradesk-settings` — объект настроек; поля `geminiApiKey` и `discordWebhookUrl` исключаются при экспорте и сохраняются текущими при импорте бэкапа;
  - `tesseradesk-tasks` — список задач;
  - `tesseradesk-reminders` — список напоминаний и статус срабатывания (`notified`);
  - `tesseradesk-note-html` — санитизированный HTML заметок;
  - `tesseradesk-recent-colors` — палитра последних цветов заметок;
  - `tesseradesk-graphs` — функции графика в `Graphs`;
  - `tesseradesk-worldclock` — сохранённые часовые пояса `WorldClock`.
- **По префиксу `converter_`**: `converter_cat`, `converter_unit1`, `converter_targetUnits` и курсы.
- **Точные ключи**: `calc-history`, `calc-mode`, `calc-radians`, `td-snippets`, `td-snippets-expanded`, `numismatics-custom`, `numismatics-custom-presets`, `numismatics-active-preset`.
- **Папка Electron `userData`**: `<userData>/plugins` (установленные плагины) и `<userData>/allowed-media.json` (белый список пользовательских аудиофайлов для `media://`).

---

## 6. Основные IPC-каналы (`electron/preload.ts`)

- **Окна и режимы**: `set-always-on-top`, `window-close`, `window-minimize`, `window-maximize`, `window-toggle-maximize`, `window-toggle-fullscreen`, `window-fullscreen`, `window-hide`, `window-show`, `window-maximized`, `ensure-minimum-size`, `resize-window`, `force-resize-window`, `set-compact-mode`, `set-mini-mode`, `open-tool-window`, `expand-for-picker`, `restore-from-picker`, `relaunch-app`.
- **Скриншоты и редактор**: `take-screenshot`, `request-screenshot-data`, `load-screenshot-data`, `cropped-screenshot`, `add-screenshot-layer`, `show-screenshot-menu`, `fast-screenshot-done`, `close-preview-window`, `open-paint`, `open-paint-with-image`.
- **Уведомления, система и хоткеи**: `show-notification`, `request-notification-data`, `notification-data`, `select-file`, `select-folder`, `update-shortcuts`, `toggle-global-shortcuts`, `set-startup-mode`, `set-language`, `kill-port`, `open-external`, `get-app-version`.
- **Автоматизация и AI**: `set-autoclicker-config`, `autoclicker-state-changed`, `set-human-typer-config`, `start-human-typing`, `update-human-typer-text`, `stop-human-typing`, `pause-human-typing`, `human-typer-state`, `human-typer-paused`, `update-ai-key`, `analyze-text`, `humanize-text`.
- **Плагины и обновления**: `get-plugins`, `install-plugin`, `uninstall-plugin`, `read-plugin-file`, `verify-plugin-zip`, `fetch-dlc-catalog`, `install-dlc-from-url`, `plugins-changed`, `send-webhook`, `check-updates`, `download-update`, `install-update`, `update-available`, `download-progress`, `update-downloaded`, `update-error`.
- **Живые обои (секретный DLC)**: `get-displays`, `set-wallpaper-enabled`, `set-wallpaper-target`, `clear-wallpaper`, `get-wallpaper-status`, `wallpaper-status-changed`.

---

## 7. Команды разработки и проверки

Выполняются в папке `d:\Yarik\Antigravity projects\flowdesk`:

| Команда | Назначение |
| --- | --- |
| `npm run dev` | Запуск Vite + Electron в режиме разработки |
| `npx tsc -b` | Проверка типов TypeScript (клиент + `electron/` + тесты) |
| `npm test` | Запуск всех 56 тестовых файлов (597 тестов) через Vitest (`vitest run`) |
| `npm run lint` | Проверка ESLint (`0` ошибок и `0` предупреждений) |
| `npm run build` | Продакшн-сборка клиента (`dist/`) и основного процесса (`dist-electron/`) |
| `npm run build:exe` | Сборка и упаковка установщика Windows через `electron-builder` |
| `npm audit --omit=dev` | Проверка уязвимостей продакшн-зависимостей |
