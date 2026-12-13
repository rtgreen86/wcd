import { useMemo } from 'react';
import type { ModalApi, ModalError, ModalResult } from './controller';
import { get } from './registry';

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
       * Запускает закрытие и не ждёт его завершения (R8/KTD3): без параметров — `{ ok: false, reason: 'dismiss' }`;
       * если диалог открыт через `prompt`, результат уходит в промис этого вызова. Статическое `canClose`
       * программное закрытие не блокирует; динамическое вето `onHide` отклоняет любое закрытие (KTD16, Q13).
       */
      close: (result?: R | ModalError) => controllerFor(id).close(result),
    }),
    [id],
  );
};