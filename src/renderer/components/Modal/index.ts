/**
 * Публичный barrel подкаталога — намеренно узкий (KTD15): базовый компонент и тип его пропов.
 * Контекст (`ModalContext.ts`), контроллер (`controller.ts`) и реестр (`registry.ts`) — внутренние
 * файлы и наружу не утекают; хук вызова `useModalDialog` добавляется в публичную поверхность
 * на шаге U6 (создан раньше — им пользуется `Modal.Header`).
 */
export { Modal } from './Modal';
export type { ModalProps } from './types';