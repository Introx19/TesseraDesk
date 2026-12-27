# GitHub Release Notes Standard

Applies to every GitHub Release created or updated for **TesseraDesk**.

## 1. Release Metadata
- **`tag_name`**: `vX.Y.Z` (must match `package.json` `version` and `src/utils/whatsNew.ts` `CURRENT_VERSION`).
- **`name` (Release title)**: strictly `TesseraDesk vX.Y.Z` (keep the theme subtitle inside the Markdown body `##` heading, not in the release title).
- **Required assets**: `TesseraDesk-Setup-X.Y.Z.exe`, `TesseraDesk-Setup-X.Y.Z.exe.blockmap`, and `latest.yml` (hyphenated filenames matching `latest.yml` per `updater_architecture.md`).

## 2. Mandatory Structure (Bilingual, Minimalist)
- **Language order**: **English first**, separated by `---`, followed by a **1-to-1 Russian section**.
- **Minimalist style — NO emojis**: do not use emojis anywhere in release titles, headings, or bullet points (especially country flag emojis such as `RU`/`US`, which break into two-letter codes on Windows).
- **No redundant `### Assets` section**: GitHub renders the Assets list automatically below the release notes.
- **Formatting**: use `- **Feature:** concise description` bullets, backticks for shortcuts (`` `Ctrl+K` ``), filenames (`` `latest.yml` ``), and code identifiers.

### Copy-Paste Template

```markdown
## TesseraDesk vX.Y.Z — <Short Theme Title>

One-sentence summary of what this release focuses on.

### <Category 1>
- **Feature:** concise description using `backticks` for shortcuts and identifiers.

### <Category 2>
- **Improvement:** concise description.

### Installation Notes
- Download and run `TesseraDesk-Setup-X.Y.Z.exe` (Windows x64).
- **Windows SmartScreen:** Since this build is not signed with a commercial EV certificate, Windows may show a SmartScreen prompt on first launch (*More info -> Run anyway*).

---

## TesseraDesk vX.Y.Z — <Краткая тема релиза>

Одно предложение о главной цели этого релиза.

### <Категория 1>
- **Функция:** краткое описание с `backticks` для хоткеев и идентификаторов.

### <Категория 2>
- **Улучшение:** краткое описание.

### Установка
- Скачайте и запустите `TesseraDesk-Setup-X.Y.Z.exe` (Windows x64).
- **Windows SmartScreen:** Поскольку сборка не подписана коммерческим EV-сертификатом, при первом запуске Windows может показать предупреждение SmartScreen (*Подробнее -> Выполнить в любом случае*).
```

*(For small patch releases, a single `### Highlights` / `### Основные изменения` heading before `Installation Notes` / `Установка` is enough.)*

## 3. Pre-Publish Checks
1. **No control characters**: never embed raw `\b`, `\0`, or unescaped backslashes inside JS/PowerShell template strings (which corrupts words like `bell.wav` / `0x80000003` into `♦ell.wav` / `♦x80000003`). Load release notes from a `.md` file or reject any ASCII control chars (`[\x00-\x08\x0b\x0c\x0e-\x1f]`) before calling the GitHub API.
2. **Sync with `WhatsNewModal`**: keep `whatsNewV...` keys in `src/i18n/texts.ts` aligned with the release highlights.
