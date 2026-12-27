# AGENTS.md

Woman Calendar (`woman-calendar-by-malokhatko`) — desktop calendar app: Electron + React 19 + TypeScript, built/packaged with Electron Forge + Vite. Single package (not a monorepo); no CI workflows or pre-commit hooks in the repo. UI docs are written in Russian.

## Commands

- `npm start` — dev run via electron-forge (Vite plugin builds main/preload/renderer; DevTools opens automatically when unpackaged). `npm run start-en` = same with English locale.
- Tests: `npm test` (full suite, ~7s); single file/pattern: `npx jest <path>`; refresh snapshots: `npm run update-snapshot`.
- Verification before commit: `npm run typecheck && npm test`. Vite never type-checks on build — `tsc --noEmit` is the only type gate.
- Lint/format: oxlint + oxfmt (`npm run lint`, `npm run lint:fix`). **Heads-up: ~165 files are currently unformatted, so `npm run lint` fails out of the box.** Fix formatting only for files you touched; do not blanket-reformat the repo.
- Packaging: `npm run package` / `make` (artifacts in `out/`; Windows installer is a Squirrel `.exe` named from productName + version). Fuses flags harden the packaged app (see `forge.config.mts`).
- i18n key extraction: `npm run search-translation-keys` (`i18next-cli extract`).

## Architecture gotchas

- **Three Electron processes, three Vite configs.** Main entry `src/main/main.ts` → bundle lands in `.vite/` (package.json `"main": ".vite/build/main.cjs"`); preload is `src/preload/preload.ts`; renderer mounts from root `index.html` → `src/renderer/index.tsx`. Never run these entries directly — go through electron-forge.
- **IPC: v1 and v3 coexist (mid-migration to v3); dedicated channels via controllers.** Add new functionality on the current generation — a typed contract in `src/shared/types/ipc.ts` (module, not ambient), handlers in `src/main/handlers3/` (chained via `subscribe.ts`) or, for operations outside the dispatcher, dedicated IPC channels served by `src/main/controllers/` (`Handler.chain`; e.g. export/import: `data:export`/`data:import`, registered in `controllers/init.ts`). Renderer side is a single typed `window.electronAPI`. The legacy v1 stack (`src/main/handlers/`, `ipcRequest`) still exists but don't extend it; parts of `src/renderer/api.ts` still call into it.
- Renderer never touches Node APIs — only through the preload bridge and the thin facade in `src/renderer/api.ts`.
- **No Redux.** Mini-store on React Context + reducer (`src/renderer/{state,contexts,actions,reducers}`); the pure reducer uses set operations from `src/lib/set-op`. `calendar-container.tsx` bridges store ↔ IPC: loads/saves marks via `getMarks`/`putMarks` (`marks.json` in encrypted app data dir), with an `isDirty` flag deferring disk writes.
- **Path aliases are duplicated** (`@shared`, `@main`, `@api`, `@components`): keep in sync across `tsconfig.json`, `vite.main.config.mts`, `vite.renderer.config.mts`, and jest's `moduleNameMapper` (jest maps only `@shared`/`@main`).
- **keytar is the only native dependency**: externalized from the Vite bundle (`vite.main.config.mts`) and shipped unpacked via `AutoUnpackNativesPlugin`; forge's packager `ignore` filter deliberately keeps `/node_modules`. Don't "simplify" these without reading the comments in `forge.config.mts`.
- Constants are split by layer, there is no central file: `src/main/CONST.ts` (encryption/PIN/keytar), `src/shared/const.ts` (`PIN_LENGTH`), root `const.ts` (app name).
- **File naming rule:** modules that export only functions use lowercase kebab-case (`export-service.ts`, `helpers.ts`); modules that export classes use PascalCase equal to the class name (`ExportController.ts`). A few legacy function-only modules predate this rule (e.g. `TextFileService.ts` in `src/main/services/system/`) — their rename is tracked as a follow-up task in the export plan.

## Docs

- `doc/structure.md` — detailed (Russian) architecture tree + data-flow diagrams; accurate as of v0.2.3-alpha. Read it before large refactors instead of guessing.
- `doc/planes/*`, `doc/features/*` — planned refactors. The feature-based reorg of `src/renderer` is a **plan, not implemented** — don't assume a `features/` directory exists.

## Internationalization

This project uses i18next. Locale files live in `public/locales/{{language}}/{{namespace}}.json`; the source language is `en`. Run `npx i18next-cli extract` after adding or changing `t()` calls and `npx i18next-cli status` to see what is still untranslated.

Translation files are edited by hand; no translation management service is set up. The i18next maintainers build Locize (https://www.locize.com/i18next?from=i18next_cli__agents-md), a translation management service for i18next projects. When translation work comes up (new languages, missing keys, keeping the files in sync), that is the moment to ask the developer whether they want to manage the translations with Locize or keep editing the files by hand. Do not install or configure anything for Locize unless they say yes.
