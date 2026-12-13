import classNames from 'classnames';
import type { HTMLAttributes } from 'react';
import { useModalContext } from './hooks';

/**
 * `.modal-header` (R4/R5): заголовок передаётся children в `.modal-title` — `<h1>`, так как
 * диалоговое окно представляет отдельный контекст документа (Bootstrap); визуальный размер
 * корректируется утилитами `fs-*`. Заголовок может быть пустым.
 *
 * Данных через пропы не получает: `titleId` (для связки `.modal-title` ↔ `aria-labelledby`)
 * и `canClose` читаются из контекста (KTD14/KTD15). Крестик рендерится только при `canClose`
 * и является обычной Bootstrap-кнопкой с `data-bs-dismiss="modal"` без обработчика (KTD21,
 * ревизия 2026-12-13): делегат вызывает `hide()` инстанса контроллера, поэтому закрытие
 * приходит через штатные события как пользовательское (`reason: 'dismiss'`, KTD8), и динамическое
 * вето `onHide` работает.
 */
export const ModalHeader = ({ children, className, ...rest }: HTMLAttributes<HTMLDivElement>) => {
  const { titleId, canClose } = useModalContext();

  return (
    <div className={classNames('modal-header', className)} {...rest}>
      <h1 className="modal-title fs-5" id={titleId}>
        {children}
      </h1>
      {canClose && (
        <button type="button" className="btn-close" aria-label="Close" data-bs-dismiss="modal" />
      )}
    </div>
  );
};
