/**
 * Публичный barrel подкаталога — намеренно узкий (KTD15): базовый компонент, хук вызова и типы.
 * Контекст (`ModalContext.ts`), контроллер (`controller.ts`) и реестр (`registry.ts`) — внутренние
 * файлы и наружу не утекают.
 */
export { Modal } from './Modal';
export { useModalDialog } from './useModalDialog';
export type { ModalProps } from './types';
export type { ModalApi, ModalError, ModalHideEvent, ModalResult } from './controller';