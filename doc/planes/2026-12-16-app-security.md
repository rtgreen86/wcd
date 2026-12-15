# Улучшение: безопасность приложения (сквозная задача)

Статус: **предложено** (2026-12-16).
Целевая архитектура: `doc/planes/2026-12-15-application-layer-architecture.md` (раздел «Общие замечания»). Разрыв: `doc/infrastructure/architecture-layers.md` (§5). Задача сквозная (main + renderer), но малая — вынесена отдельно, чтобы не размывать файловые планы слоёв.

## Текущее состояние

- `BrowserWindow.webPreferences` (`src/main/main.ts`) задаёт только `preload`. Остальные флаги работают на дефолтах Electron ≥20 (`contextIsolation: true`, `nodeIntegration: false`, sandbox по умолчанию включён при выключенном nodeIntegration) — но **явно не зафиксированы в коде**, поэтому легко регрессировать при рефакторинге.
- CSP отсутствует: в `index.html` есть только комментарий-ссылка на документ Electron Security Guidelines, самой meta-policy нет.
- Ограничений навигации нет: ни `setWindowOpenHandler`, ни обработки `will-navigate`/`will-attach-webview` (проверено поиском — 0 совпадений). Внешняя ссылка из renderer откроет новое окно с webContents приложения.

## Целевое состояние (по плану)

«Безопасность: contextIsolation: true, sandbox: true, nodeIntegration: false, CSP, ограничение навигации и window.open» (цитата плана).

## Задачи

**T1. Явные флаги webPreferences.**
В `createWindow()` указать явно: `sandbox: true`, `contextIsolation: true`, `nodeIntegration: false`. Внимательно: в `main.ts` остался комментарий про баг sandbox_bundle.js (electron/electron#32133) — он относился к devtools-installer (закомментирован); после включения явного `sandbox` проверить packaged-сборку (`npm run package`) на запуск preload.

**T2. CSP для renderer.**
Добавить CSP-политику: базовый вариант `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:">` — но учесть: Vite dev-сервер требует `connect-src` с ws/dev-хостов и, возможно, inline-скриптов HMR. Рекомендация: строгую policy применять только в packaged-режиме (через `session.defaultSession.webRequest.onHeadersReceived` с подстановкой CSP-заголовка), в dev не мешать HMR.

**T3. Запрет навигации и новых окон.**
- `mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))`.
- Обработчик `will-navigate`: разрешить только `MAIN_WINDOW_VITE_DEV_SERVER_URL` (dev) и локальный файл renderer (prod), остальное — `event.preventDefault()`.
- Это закрывает риск «внешний контент → навигация main-окна» из плана («Renderer формально недоверенная зона»).

## Зависимости

Независима от планов слоёв; рекомендуется выполнять до или параллельно с унификацией IPC (план 2026-12-13), чтобы одна разовая ручная проверка packaged-сборки покрывала оба изменения.

## Проверка

- `npm run package` → установка и запуск установщика: приложение работает, preload активен (PIN/marks загружаются), DevTools не нужен в prod.
- Ручная проверка: попытка `window.open('https://example.com')` из консоли renderer — окно не создаётся; навигация main-окна на внешний URL блокируется.
- В packaged-сборке CSP-заголовок присутствует (проверить через DevTools → Network → headers документа).