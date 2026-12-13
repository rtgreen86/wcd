import classNames from 'classnames';
import type { HTMLAttributes } from 'react';
import { useModalContext } from './ModalContext';
import { useModalDialog } from './useModalDialog';

/**
 * `.modal-header` (R4/R5): заголовок передаётся children в `.modal-title` — `<h1>`, так как
 * диалоговое окно представляет отдельный контекст документа (Bootstrap); визуальный размер
 * корректируется утилитами `fs-*`. Заголовок может быть пустым.
 *
 * Данных через пропы не получает: `titleId` (для связки `.modal-title` ↔ `aria-labelledby`)
 * и `canClose` читаются из контекста (KTD14/KTD15). Крестик рендерится только при `canClose`
 * и закрывает диалог через тот же публичный хук — путь пользовательского закрытия
 * (`reason: 'dismiss'`, KTD8); data-атрибуты Bootstrap здесь не используются (KTD21).
 */
export const ModalHeader = ({ children, className, ...rest }: HTMLAttributes<HTMLDivElement>) => {
  const { id, titleId, canClose } = useModalContext();
  const dialog = useModalDialog(id);

  return (
    <div className={classNames('modal-header', className)} {...rest}>
      <h1 className="modal-title fs-5" id={titleId}>
        {children}
      </h1>
      {canClose && (
        <button type="button" className="btn-close" aria-label="Close" onClick={() => dialog.close()} />
      )}
    </div>
  );
};