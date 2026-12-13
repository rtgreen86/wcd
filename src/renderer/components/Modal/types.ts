import type { HTMLAttributes } from 'react';
import type { ModalHideEvent } from './controller';

/**
 * Публичные пропы базовой `<Modal>`.
 *
 * Собственная публичная поверхность минимальна (R3/R10): id диалога, статическая
 * отменяемость `canClose` и ровно четыре зеркала событий Bootstrap, именуемых строго
 * `onX`. Всё остальное приходит rest-спредом на корневой `.modal` (KTD25/R18) — включая
 * aria-атрибуты доступности. Контролируемого режима (`isOpen`) нет: открытие/закрытие
 * выполняется только программно через хук `useModalDialog(key)` (R19).
 */
export interface ModalProps extends HTMLAttributes<HTMLDivElement> {
  /**
   * Id диалога: ключ реестра контроллеров и DOM-id корневого `.modal` (R8, KTD10).
   * Формат — голый id без решётки; как CSS-селектор не используется.
   */
  id: string;

  /**
   * Статическая отменяемость, значение по умолчанию `true` (R3, Q5 решён): при `false`
   * блокируются все пользовательские попытки закрытия (Esc, backdrop, крестик), а экземпляр
   * Bootstrap создаётся с конфигом `{ backdrop: 'static', keyboard: false }`. Программный
   * `close(result?)` этим пропом не блокируется; отклонить его может только динамическое
   * вето через `onHide` (KTD16, Q13 решён).
   */
  canClose?: boolean;

  /** Зеркала событий Bootstrap (R10/KTD5); актуальные значения подставляются контроллеру на каждом рендере. */
  onShow?: (event: CustomEvent) => void;
  onShown?: (event: CustomEvent) => void;
  /**
   * Событие закрытия — собственный объект `{ reason: 'dismiss' | 'programmatic', preventDefault() }`,
   * а не нативное DOM-событие Bootstrap (KTD16): синхронный `preventDefault()` отклоняет
   * любое закрытие, включая программное.
   */
  onHide?: (event: ModalHideEvent) => void;
  onHidden?: (event: CustomEvent) => void;
}