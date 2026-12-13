/**
 * Типы контракта императивного вызова диалога — без React (R8, KTD2–KTD4).
 *
 * Общие контракты, которыми пользуются и контроллер (`ModalController.ts`), и React-слой
 * (`Modal.tsx`, `hooks.ts`). React-типы пропов отдельных компонентов живут в файлах этих
 * компонентов: `ModalProps` — в `Modal.tsx` (ревью 2026-12-13, замечание 4).
 */

/**
 * Четырёхвариантный результат `prompt()` (R8): успех / отмена / сбой / размонтирование.
 * Сбой — значение результата, а не исключение (Q3/R8); все варианты инлайновые, отдельного
 * именованного типа ошибки нет (ревью 2026-12-13, замечание 5). Там, где нужна только форма
 * сбоя, используется сужение: `Extract<ModalResult<R>, { ok: false; reason: 'error' }>`.
 */
export type ModalResult<R> =
  | { ok: true; data: R }
  /** Пользователь закрыл диалог / `close()` без результата / внешнее закрытие без результата. */
  | { ok: false; reason: 'dismiss' }
  /** Сбой операции; причина — в `error` (необязательно: может отсутствовать). */
  | { ok: false; reason: 'error'; error?: Error }
  /** Диалог размонтирован во время ожидания. */
  | { ok: false; reason: 'unmount' };

/**
 * Конфиг Bootstrap-инстанса (KTD17). Выводится внутри `Modal` из пропа `canClose`
 * (`false` → `backdrop: 'static'`, `keyboard: false`); отдельных пропов `backdrop`/`keyboard` нет.
 * Контроллер флаг `canClose` не хранит — ему достаточно вычисленных значений (ревью 2026-12-13, замечание 13).
 */
export interface ModalConfig {
  backdrop: boolean | 'static';
  focus: boolean;
  keyboard: boolean;
}

/**
 * Собственный объект события `onHide` (KTD16/R10) — не нативное DOM-событие.
 * Синхронный `preventDefault()` отклоняет закрытие; вето действует на **все** закрытия,
 * включая программное `close(result?)` (Q13 решён).
 */
export interface ModalHideEvent {
  /** Инициатор закрытия: пользователь (`dismiss`) либо программный вызов `close()` (`programmatic`). */
  reason: 'dismiss' | 'programmatic';
  preventDefault(): void;
}

/**
 * Коллбэки контроллера — зеркала событий Bootstrap, именуются строго `onX` (R10).
 * Актуальные значения подставляются извне через `setHandlers`, поэтому подписки
 * не пересоздаются (KTD5, latest-ref). Канал `hidePrevented` наружу не создан — ровно
 * четыре канала подписок по R10 (Q10 решён; ревью 2026-12-13, замечание 7):
 * `hidePrevented.bs.modal` диспатчится только при «дрожании» статического фона, а закрытие,
 * отклонённое `preventDefault()`, bootstrap-событий не порождает вообще.
 */
export interface ModalHandlers {
  onShow?: (event: CustomEvent) => void;
  onShown?: (event: CustomEvent) => void;
  onHide?: (event: ModalHideEvent) => void;
  onHidden?: (event: CustomEvent) => void;
}
