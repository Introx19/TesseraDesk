# TesseraDesk / Flowdesk - Project Guidelines & Knowledge Base

This file contains the core architecture rules, known bugs, and constraints for the TesseraDesk project.
**EVERY AGENT MUST READ THIS BEFORE MODIFYING CODE TO AVOID BREAKING EXISTING FUNCTIONALITY.**

## 1. Tech Stack
- **Frontend**: React 19, TypeScript, Vite, CSS (No Tailwind, use custom CSS).
- **Backend**: Electron (main.ts, preload.mjs).
- **Packaging**: electron-builder (`npm run build:exe`).
- **Auto-Update**: `electron-updater` (using GitHub Releases).

## 2. Core Architecture Rules
- **IPC Communication**: NEVER call Node.js functions directly in React. Always use `window.electronAPI`. If you need a new method, you MUST add it to three places:
  1. `electron/preload.ts` (contextBridge)
  2. `electron/main.ts` (ipcMain.on/handle)
  3. `src/types/global.d.ts` (ElectronAPI interface)
- **Settings & State**: Global app state and shortcuts are managed in `src/contexts/SettingsContext.tsx`. Do not bypass it.
- **Styling**: Stick to the custom `data-style` and `data-theme` CSS variables in `index.css`. DO NOT introduce inline styles for colors unless dynamically calculated. Use `.icon-btn`, `.btn-primary`, `.btn-secondary`.

## 3. Critical Mechanical Gotchas (DO NOT BREAK THESE)

### A. The EyeDropper API (Color Picker)
- **Constraint**: `EyeDropper` API requires a user gesture and CANNOT work if the window is hidden, out of focus, or if it takes too long to resize the window asynchronously.
- **Rule**: If you need to "hide" the window to take a screenshot or use the color picker, DO NOT use `ipcMain` to call `win.hide()`. It breaks the EyeDropper context.
- **Workaround**: Instead, set `document.body.style.opacity = '0'` and `document.body.style.pointerEvents = 'none'` in React.
- **Resizing**: Before opening the EyeDropper, the window must be expanded to full screen so the picker can select anywhere on the screen. Use synchronous IPC: `window.electronAPI.expandForPicker()` (using `ipcRenderer.sendSync`) so the JavaScript execution thread blocks and preserves the user gesture context.

### B. Auto-Updater & GitHub Releases (STRICT RULE - NO SPACES OR DOTS IN ASSET FILENAMES)
- **Constraint**: `electron-updater` **must never** receive release files with spaces in their filenames when uploaded to GitHub.
- **Rule**: GitHub replaces spaces with dots (`TesseraDesk.Setup.1.8.0.exe`), whereas `electron-builder` writes hyphens into `latest.yml` (`TesseraDesk-Setup-1.8.0.exe`). That mismatch breaks auto-updates with a `404` error.
- **Workaround**: ALWAYS ensure uploaded `.exe` and `.blockmap` files use hyphenated names (for example, `TesseraDesk-Setup-1.8.0.exe`, `TesseraDesk-Setup-1.8.0.exe.blockmap`) when uploading to GitHub via the `?name=...` API query parameter. Uploaded filenames must EXACTLY match the `path`/`url` fields in `latest.yml`.

### C. Windows Taskbar Icon & electron-builder
- **Constraint**: Whenever the application icon (`icon.png`) is updated, verify that `electron-builder` regenerated the `.ico` file.
- **Rule**: The freshly generated `.ico` file is placed in the hidden `release/.icon-ico/` folder.
- **Workaround**: Copy it to `build/icon.ico` before the final build so the packaged `.exe` and Windows taskbar display the new icon (with `"icon": "build/icon.ico"` in `package.json`).

### D. Scrollable Lists inside Flexbox (UI/CSS)
- **Constraint**: Scrollable lists (`overflow-y: auto`) placed inside a flex container can collapse or squish vertically.
- **Rule**: Always give the scrolling parent container `flex: 1` and `min-height: 0`, and set `flex-shrink: 0` on list items so items scroll cleanly instead of collapsing when new entries are added.

### E. Global Shortcuts
- **Constraint**: Global shortcuts block those keys across the entire OS.
- **Rule**: Only register shortcuts that the user explicitly activated in Settings. Re-register them when `SettingsContext` updates via `window.electronAPI.updateShortcuts()`. Always unregister them when disabling shortcuts.

### F. Backend & `main.ts` Modularization
- **Constraint**: `electron/main.ts` must not turn into a monolith of unrelated handlers.
- **Rule**: NEVER dump feature logic and IPC handlers directly into `main.ts`. Keep all domain logic in dedicated modules under `electron/modules/` (e.g., `windowManager.ts`, `pluginManager.ts`, `screenshotManager.ts`). `main.ts` must remain a thin orchestration layer (`app.whenReady` and module initialization).

### G. GitHub Release Notes Formatting
- **Rule**: Every GitHub Release description must strictly follow `.agents/rules/github_release_notes.md`: minimalist style (zero emojis or flag icons), English section first followed by `---` and a 1-to-1 Russian section, release title `TesseraDesk vX.Y.Z`, `Installation Notes` / `Установка` sections (no manual `Assets` block), and a control-character check before sending to the GitHub API.

## 4. How to Add New DLC / Features
1. Create a `.tsx` file in `src/components/dlc/`.
2. Add the toggle state to `SettingsState` in `SettingsContext.tsx`.
3. Add translations in `src/i18n/texts.ts`.
4. Register the UI in `App.tsx` conditionally rendering based on `settings[featureName]`.
5. Every new feature must include complete English and Russian localizations and support all app themes from day one.
