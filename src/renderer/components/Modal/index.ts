/**
 * Публичный barrel подкаталога — намеренно узкий (KTD15): базовый компонент, хук вызова и типы.
 * Контекст (`ModalContext.ts`), контроллер (`ModalController.ts`) и реестр (`registry.ts`) — внутренние
 * файлы и наружу не утекают. React-тип пропов `ModalProps` живёт в файле компонента (ревью 2026-12-13, замечание 4);
 * общие контракты без React — в `types.ts`.
 */
export { Modal } from './Modal';
export type { ModalProps } from './Modal';
export { useModalDialog } from './hooks';
export type { ModalApi } from './ModalController';
export type { ModalHideEvent, ModalResult } from './types';
