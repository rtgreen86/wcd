import { useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import Button from '../Button';
import InputPin from '../controls/InputPin';
import { removePin } from '../../api';
import { Modal, useModalDialog } from '../Modal';
import type { ModalHideEvent } from '../Modal';

/**
 * Ключ диалога: ключ реестра контроллеров и DOM-id корневого `.modal` (голый id без решётки — R8).
 * Экспортируется, чтобы вызывающий код открывал диалог через `useModalDialog(DELETE_PIN_MODAL_ID)`.
 */
export const DELETE_PIN_MODAL_ID = 'modal-delete-pin';

const PIN_LENGTH = 4;

export interface DeletePinModalProps {
  title?: string;
}

/**
 * Бизнес-диалог «Delete PIN» (R12, сценарий 2). Отличие от Set: при неверном PIN окно НЕ
 * закрывается — диалог сам показывает inline-ошибку «Incorrect PIN» и ждёт повторной попытки
 * (прежнее поведение `onFail` без вызова вызывающего кода); успешное удаление закрывает
 * диалог значением `true`, вызывающий код получает его из промиса `prompt()` (R8/Q3).
 * Busy-блокировка — динамическое вето через `onHide` с `preventDefault()` при
 * `reason === 'dismiss'` (KTD16, как раньше делал `blockClosingRef`): крестик и Cancel — кнопки
 * с `data-bs-dismiss="modal"` (KTD21, ревизия 2026-12-13), их закрытие приходит в контроллер
 * событием. Сбой транспорта IPC при отправке обрабатывается так же inline, без закрытия окна.
 */
export const DeletePinModal = ({ title = 'Delete PIN' }: DeletePinModalProps) => {
  // Связь submit-кнопки с формой — нативный атрибут `form` (KTD13).
  const formId = useId();
  const dialog = useModalDialog(DELETE_PIN_MODAL_ID);

  const pinRef = useRef<HTMLInputElement>(null);

  const [pin, setPin] = useState('');
  const [isBusy, setBusy] = useState(false);
  const [error, setError] = useState('');

  function getMessage() {
    if (isBusy) return 'Please Wait';
    if (error) return error;
    return 'Enter current PIN code to remove.';
  }

  function handleShown() {
    // Автофокус на поле формы — в `shown` (недостаток 7); базовая `Modal` фокус не делает.
    pinRef.current?.focus();
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);

    try {
      const success = await removePin(pin);
      if (success) {
        // Успех — значением `true`; вызывающий код наблюдает `{ ok: true, data: true }` в промисе `prompt()`.
        dialog.close(true);
      } else {
        // Неверный PIN — ветка inline-ошибки: окно остаётся открытым для повторной попытки.
        setError('Incorrect PIN');
      }
    } catch {
      // Сбой транспорта IPC — inline-ветка без закрытия окна (в отличие от SetPinModal, где
      // вызывающий код обрабатывает результат `{ ok: false, reason: 'error' }`): пользователь
      // может повторить или отменить. Без этой ветки реджект промиса оставлял бы поля и кнопки
      // заблокированными навсегда (ревью 2026-12-13, замечание 3).
      setError('Failed to remove PIN.');
    } finally {
      setBusy(false);
    }
  }

  function handleHide({ reason, preventDefault }: ModalHideEvent) {
    // Вето на время отправки блокирует любое пользовательское закрытие (крестик/Cancel через
    // data-bs-dismiss, Esc, фон); программное закрытие из submit проходит (KTD16).
    if (reason === 'dismiss' && isBusy) preventDefault();
  }

  function handleHidden() {
    setBusy(false);
    setError('');
    setPin('');
  }

  const isSubmitDisabled = isBusy || pin.length !== PIN_LENGTH;

  return (
    <Modal id={DELETE_PIN_MODAL_ID} onShown={handleShown} onHide={handleHide} onHidden={handleHidden}>
      <Modal.Header>{title}</Modal.Header>
      <Modal.Body>
        {/* Форма внутри содержимого диалога; submit-кнопка в футере связана атрибутом `form` (KTD13). */}
        <form id={formId} onSubmit={handleSubmit} noValidate>
          <p>{getMessage()}</p>
          <InputPin ref={pinRef} name="pin-1" maxLength={PIN_LENGTH} value={pin} onChange={setPin} disabled={isBusy}></InputPin>
        </form>
      </Modal.Body>
      <Modal.Footer>
        <Button type="submit" className="btn-danger" form={formId} disabled={isSubmitDisabled}>Delete</Button>
        {/* Кнопка закрытия через data-API Bootstrap: клик → hide() инстанса контроллера → reason 'dismiss' (KTD21 рев.). */}
        <Button type="button" className="btn-secondary" data-bs-dismiss="modal">Cancel</Button>
      </Modal.Footer>
    </Modal>
  );
};

export default DeletePinModal;