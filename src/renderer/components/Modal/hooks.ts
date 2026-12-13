import { useContext, useMemo } from 'react';
import type { ModalApi } from './ModalController';
import type { ModalResult } from './types';
import { get } from './registry';
import { ModalContext, type ModalContextValue } from './ModalContext';

/**
 * Хуки подкаталога модальных диалогов — все в одном файле (ревью 2026-12-13, замечания 11/15):
 * публичный `useModalDialog(id)` для вызова диалога и внутренний `useModalContext()` для
 * содержимого. Наружу через barrel экспортируется только `useModalDialog` (KTD15).
 */

// ── useModalDialog — публичный хук вызова ────────────────────────────────────

/**
 * Поиск контроллера в реестре **в момент вызова**, а не при рендере (KTD1): хук — чистый прокси
 * по id, ничего не хранит и ни на что не подписывается. Вызов до монтирования диалога — ошибка UI:
 * `show`/`prompt` реджектятся исключением с id, `close` бросает его же (KTD24); ожидания
 * «появления» диалога нет.
 */
const controllerFor = (id: string) => {
  const controller = get(id);
  if (!controller) {
    throw new Error(`Modal "${id}" is not mounted — call it only after <Modal id="${id}"> has rendered (KTD24).`);
  }
  return controller;
};

/**
 * Публичный хук вызова диалога по ключу — голый id без решётки (`my-modal`, `age-modal`).
 * Ровно три метода (R8, KTD3): отдельного `hide()` нет — закрытие выполняется только `close()`.
 * Стабильный объект через `useMemo` по id; типизация `Data`/`Result` задаётся вызывающим кодом.
 */
export const useModalDialog = <D = unknown, R = unknown>(id: string): ModalApi<D, R> => {
  return useMemo<ModalApi<D, R>>(
    () => ({
      /** Показывает диалог; промис резолвится на событии `shown` (R8). */
      show: (data?: D) => {
        try {
          return controllerFor(id).show(data);
        } catch (error) {
          return Promise.reject(error); // реджект тем же исключением, без «висящих» промисов
        }
      },

      /** Показывает и ждёт закрытия; промис резолвится на `hidden` результатом (R8/KTD2). */
      prompt: (data?: D) => {
        try {
          // Реестр стирает типы — рантайм-гарантия соответствует вызову через этот же хук.
          return controllerFor(id).prompt(data) as Promise<ModalResult<R>>;
        } catch (error) {
          return Promise.reject(error);
        }
      },

      /**
       * Попытка закрытия — fire-and-forget (R8/KTD3): не ждёт завершения и не даёт обратной связи
       * о нём; наблюдение за закрытием — через подписку на `onHidden` или промис `prompt()` этого
       * вызова. Без параметров — `{ ok: false, reason: 'dismiss' }`; аргумент `result` доходит туда
       * только, если закрытие реально состоялось: вето `onHide` откатывает его, а вызовы до события
       * `shown` игнорируются (ревью 2026-12-13, замечание 2). Статическая отменяемость программное
       * закрытие не блокирует; динамическое вето отклоняет любое закрытие (KTD16, Q13).
       */
      // Форма ошибки сужается из контракта результата — отдельного именованного типа нет
      // (ревью 2026-12-13, замечание 5).
      close: (result?: R | Extract<ModalResult<R>, { ok: false; reason: 'error' }>) =>
        controllerFor(id).close(result),
    }),
    [id],
  );
};

// ── useModalContext — внутренний хук содержимого ─────────────────────────────

/**
 * Хук содержимого диалога (KTD19): секции получают `titleId`/`canClose`, содержимое — `data`.
 * Канал закрытия через контекст не создаётся — содержимое вызывает тот же публичный хук:
 * `useModalDialog(id).close(result?)` (R8, Q2 решён). Бросает ошибку вне `<Modal>`.
 */
export const useModalContext = (): ModalContextValue => {
  const value = useContext(ModalContext);
  if (!value) {
    throw new Error('useModalContext() must be used within <Modal>.');
  }
  return value;
};
