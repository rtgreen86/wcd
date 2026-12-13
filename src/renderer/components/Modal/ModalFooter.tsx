import classNames from 'classnames';
import type { HTMLAttributes } from 'react';

/**
 * Тонкая обёртка над `.modal-footer` (R5): кнопки собирает бизнес-диалог; submit-кнопка
 * связывается с формой нативным атрибутом `form={useId()}` в коде диалога (KTD13).
 */
export const ModalFooter = ({ children, className, ...rest }: HTMLAttributes<HTMLDivElement>) => (
  <div className={classNames('modal-footer', className)} {...rest}>
    {children}
  </div>
);