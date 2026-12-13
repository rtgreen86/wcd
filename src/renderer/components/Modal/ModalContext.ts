import { createContext, useContext } from 'react';

/**
 * Внутренний контекст содержимого диалога (KTD19): секции получают `titleId` и `canClose`,
 * содержимое — `data` без пропа (поток данных KTD2). Канал закрытия через
 * контекст НЕ создаётся — содержимое вызывает тот же публичный хук: `useModalDialog(id).close(result?)`
 * (R8, Q2 решён); поле `id` присутствует именно для того, чтобы секции могли так закрыть диалог.
 *
 * Файл внутренний: наружу через публичный barrel (`index.ts`) не экспортируется (KTD15).
 */
export interface ModalContextValue {
  /** Id диалога — ключ реестра; используется содержимым для `useModalDialog(id)`. */
  id: string;

  /**
   * Id заголовка: проставляется на `.modal-title` внутри `Modal.Header` и в `aria-labelledby`
   * корневого `.modal` (R4/R18, KTD15). Id рождается один раз в `Modal`, поэтому связка не может разойтись.
   */
  titleId: string;

  /** Актуальное значение `canClose`: крестик рендерится только при `true` (R3/KTD14). */
  canClose: boolean;

  /**
   * Данные, переданные в `show(data)`/`prompt(data)` (KTD2/R9): фиксируются в React-state до показа
   * (коммит ждёт `flushSync`), поэтому первый кадр содержимого отрисуется уже с ними.
   */
  data: unknown;
}

export const ModalContext = createContext<ModalContextValue | null>(null);

/** Хук содержимого диалога: бросает ошибку вне `<Modal>` (KTD19). */
export const useModalContext = (): ModalContextValue => {
  const value = useContext(ModalContext);
  if (!value) {
    throw new Error('useModalContext() must be used within <Modal>.');
  }
  return value;
};