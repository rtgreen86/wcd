/**
 * Единый источник IPC-типов (renderer ↔ main) — модуль `src/shared/types/ipc.ts`
 * (R4/KTD5 плана `doc/planes/done/2026-12-13-fix-preload-types-error.md`).
 *
 * Потребление — явными импортами: main/renderer через алиас `@shared/types/ipc`
 * (настроен в tsconfig и vite-конфигах), preload — только `import type`
 * (алиасов в `vite.preload.config.mts` нет; type-only импорты стираются esbuild при сборке).
 *
 * Состав:
 * - контракт v3 (канал `ipc-dispatch`): карты запросов/ответов и производные типы;
 * - задел типов событий main→renderer (T3 плана `2026-12-16-ipc-preload-layer.md`);
 * - legacy-типы v1/v2 — подлежат удалению вместе со своим поколением (Q10, KTD4).
 *
 * Переходное состояние: старые ambient-файлы (`src/shared/types/ipc.d.ts`,
 * `src/types/electron-api.d.ts`, `src/types/interface.d.ts`) ещё существуют и удаляются
 * атомарно на U5 вместе с переписыванием preload; дубль `src/shared/ipc-types.d.ts` удалён
 * здесь (U2). До U5 модуль коде не ссылается — единым источником он станет на U5.
 */

// ─── Контракт v3 (канал `ipc-dispatch`) ─────────────────────────────────────

/**
 * Payload запроса по типу. Q1 (закрыт 2026-12-18): в `data:export`/`data:put` —
 * `content: string` вместо неопределённого типа `data` (TS2304 в старом ambient-файле).
 */
export interface IpcRequestMap {
  'app:init': { lang: string };
  /** @deprecated Обработчика в `handlers3` нет; v1-аналог через `ipcRequest` (`getToken`). Помечен на удаление — Q5/KTD8/U6. */
  'auth:get-token': { pin: string | null };
  /** @deprecated Обработчика в `handlers3` нет; v1-аналог через `ipcRequest`. Помечен на удаление — Q5/KTD8/U6. */
  'auth:dispose-token': { token: string };
  'auth:change-pin': { oldPin: string | null; newPin: string | null };
  'auth:sign-in': { pin: string | null };
  'auth:sign-out': void;
  'data:get': { token: string; key: string };
  'data:init': { token: string };
  'data:put': { token: string; key: string; content: string };
  'data:wipe': { token: string; key: string };
}

/**
 * Успешный ответ по типу запроса. Ключи — подмножество ключей `IpcRequestMap`.
 * Типы запросов без записи здесь (`app:init`, `auth:get-token`, `auth:dispose-token` —
 * обработчиков нет) получают в `IpcResponse` только fail-вариант; запись появится
 * вместе с реальным обработчиком (полная миграция v1/v2 на контракт v3 — отдельная задача, Q2/KTD4).
 */
export interface IpcResponseMap {
  'auth:change-pin': void;
  'auth:sign-in': { token: string };
  'auth:sign-out': void;
  'data:get': { content: string };
  'data:init': void;
  'data:put': void;
  'data:wipe': void;
}

/**
 * Формат штатного сбоя (Q4/KTD7, закрыты 2026-12-18): передаётся только `message`;
 * поле `error` убрано из контракта. Исключения, доходящие до renderer как rejection
 * `ipcRenderer.invoke`, остаются объектами `Error` и в fail-payload не оборачиваются.
 */
export interface IpcFailPayload {
  message: string;
}

export type IpcRequestType = keyof IpcRequestMap;

export type IpcRequest = {
  [K in IpcRequestType]: { type: K; payload: IpcRequestMap[K] };
}[IpcRequestType];

/**
 * Union ответов. Success-ветка строится по ключам `IpcResponseMap`, пересечённым с типами
 * запросов, — иначе TS2536 «Type 'K' cannot be used to index type 'IpcResponseMap'»
 * (в старом ambient-файле карта не покрывала все ключи `IpcRequestMap`; ошибка была
 * скрыта `skipLibCheck` и проявлялась только при `--skipLibCheck false`).
 */
export type IpcResponse =
  | {
      [K in keyof IpcResponseMap & IpcRequestType]: {
        type: K;
        status: 'success';
        payload: IpcResponseMap[K];
      };
    }[keyof IpcResponseMap & IpcRequestType]
  | {
      [K in IpcRequestType]: {
        type: K;
        status: 'fail';
        payload: IpcFailPayload;
      };
    }[IpcRequestType];

export type IpcRequestFor<T extends IpcRequestType> = Extract<
  IpcRequest,
  { type: T }
>;

export type IpcResponseFor<T extends IpcRequestType> = Extract<
  IpcResponse,
  { type: T }
>;

// ─── События main → renderer (задел) ────────────────────────────────────────

/**
 * Задел типов payload событий main→renderer (T3 плана `2026-12-16-ipc-preload-layer.md`):
 * карта «канал события → payload», соглашение об именовании — префикс `evt:`
 * (например, `'evt:export-progress'`). Сами события вне объёма задачи унификации поколений;
 * карта заполняется при появлении каналов (T3/T4 плана ipc-preload-layer).
 */
export interface MainToRendererEvents {
  // Пример будущей записи: 'evt:export-progress': { done: number, total: number };
}

// ─── Legacy v1 (канал `ipc-request`) — подлежит удалению/миграции вместе с поколением ─

/**
 * Payload v1. Контракт включён в единый объект как есть (KTD4); миграция на типизированный
 * контракт v3 (`auth:*` и т.п.) — отдельная задача (Q2), так как v3-аналоги покрывают не все вызовы.
 */
export type V1IpcPayload = {
  strings?: Record<string, string>;
  numbers?: Record<string, number>;
  flags?: Record<string, boolean>;
  data?: Record<string, unknown>;
};

export type V1IpcRequest = {
  endpoint: string;
  token?: string;
  payload?: V1IpcPayload;
};

export type V1IpcResponse = {
  success: boolean;
  message?: string;
  payload?: V1IpcPayload;
};

// ─── Dedicated-каналы экспорта/импорта (план `doc/planes/done/2026-12-19-export.md`) ─

/**
 * Соглашение об ошибках контроллеров (controllers/*): обработчик ловит ожидаемые
 * исключения операционного слоя и возвращает результат `{ success: false, message }`
 * (`FailedResult`). Исключение, брошенное наружу из `ipcMain.handle`, — только ошибка
 * программиста (например, запрос не в свою цепочку); такие ошибки уходят в renderer
 * как rejection `ipcRenderer.invoke` и не превращаются в fail-payload.
 */
export type SuccessResult = { success: true };

export type FailedResult = { success: false, message: string };

export type ExportDataPayload = {
  token: string | null,
  data: string,
};

export type ImportResult = { success: true, data: string } | FailedResult;

/** Карта dedicated IPC-каналов (вне диспетчера `ipc-dispatch`): канал → аргументы/результат. */
export interface InvokeChannels {
  'data:export': { args: [payload: ExportDataPayload]; result: SuccessResult | FailedResult };
  'data:import': { args: [], result: ImportResult };
}

