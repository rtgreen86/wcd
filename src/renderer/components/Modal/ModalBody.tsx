import classNames from 'classnames';
import type { HTMLAttributes } from 'react';

/**
 * Тонкая обёртка над `.modal-body` (R5): содержимое секции — ответственность бизнес-диалога.
 * Базовая `Modal` формами и отправкой не владеет (R11/R12).
 */
export const ModalBody = ({ children, className, ...rest }: HTMLAttributes<HTMLDivElement>) => (
  <div className={classNames('modal-body', className)} {...rest}>
    {children}
  </div>
);