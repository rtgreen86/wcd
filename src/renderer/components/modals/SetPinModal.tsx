import { useEffect, useId, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import Button from '../Button';
import InputPin from '../controls/InputPin';
import { setPin } from '../../api';
import { Modal, useModalDialog } from '../Modal';
import type { ModalHideEvent } from '../Modal';

/**
 * Ключ диалога: ключ реестра контроллеров и DOM-id корневого `.modal` (голый id без решётки — R8).
 * Экспортируется, чтобы вызывающий код открывал диалог через `useModalDialog(SET_PIN_MODAL_ID)`.
 */
export const SET_PIN_MODAL_ID = 'modal-set-pin';

const PIN_LENGTH = 4;

export interface SetPinModalProps {
  title?: string;
}

/**
 * Бизнес-диалог «Set PIN» — владеет формой и асинхронным запросом целиком (R12, сценарий 2):
 * состояние busy-блокировки и блокировка полей на время отправки. Крестик и Cancel — обычные
 * Bootstrap-кнопки с `data-bs-dismiss="modal"` без обработчиков (KTD21, ревизия 2026-12-13):
 * их закрытие приходит в контроллер событием с `reason: 'dismiss'` и блокируется динамическим
 * вето через `onHide` с `preventDefault()` при busy (KTD16). Результат уходит вызывающему коду
 * промисом `prompt()`: успех закрывает диалог значением `true`, сбой — формой
 * `{ ok: false, reason: 'error' }` (R8/Q3): окно при этом закрывается так же, как в прежней
 * версии, а сообщение об ошибке показывает вызывающий код. Форма очищается между показами
 * (Q8) — и ленивым размонтированием содержимого (KTD7), и сбросом состояния на `onHidden`.
 */
export const SetPinModal = ({ title = 'Set PIN' }: SetPinModalProps) => {
  // Связь submit-кнопки с формой — нативный атрибут `form` (KTD13).
  const formId = useId();
  const dialog = useModalDialog(SET_PIN_MODAL_ID);

  const pin1Ref = useRef<HTMLInputElement>(null);
  const pin2Ref = useRef<HTMLInputElement>(null);
  const submitBtnRef = useRef<HTMLButtonElement>(null);

  const [pin1, setPin1] = useState('');
  const [pin2, setPin2] = useState('');
  const [isBusy, setBusy] = useState(false);

  function getMessage() {
    if (isBusy) return 'Applying code. Please Wait.';
    if (pin1.length < PIN_LENGTH) return 'Enter new PIN code to protect your application data.';
    if (pin1.length === PIN_LENGTH && pin2 !== pin1) return 'Reenter PIN to second field.';
    if (pin2.length === PIN_LENGTH && pin1 !== pin2) return 'Entried PIN codes are different.';
    return 'Press Set button.';
  }

  function handlePin1Change(value: string) {
    setPin1(value);
    if (value.length === PIN_LENGTH) pin2Ref.current?.focus();
  }

  function handleShown() {
    // Автофокус на поле формы — в `shown` (недостаток 7); базовая `Modal` фокус не делает.
    pin1Ref.current?.focus();
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);

    try {
      const success = await setPin(null, pin1);
      // Успех — значением `true` (у вызывающего кода результат `{ ok: true }`); сбой — формой ошибки.
      dialog.close(success ? true : { ok: false, reason: 'error' });
    } catch (error) {
      // Сетевой сбой запроса — тоже ветка результата, а не исключение (Q3/KTD4).
      dialog.close({ ok: false, reason: 'error', error: error instanceof Error ? error : undefined });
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
    setPin1('');
    setPin2('');
  }

  // Кнопка отправки получает фокус при готовности формы — прежнее поведение.
  const isSubmitDisabled = isBusy || pin1.length !== PIN_LENGTH || pin1 !== pin2;
  useEffect(() => {
    if (!isSubmitDisabled) submitBtnRef.current?.focus();
  }, [isSubmitDisabled]);

  return (
    <Modal id={SET_PIN_MODAL_ID} onShown={handleShown} onHide={handleHide} onHidden={handleHidden}>
      <Modal.Header>{title}</Modal.Header>
      <Modal.Body>
        {/* Форма внутри содержимого диалога; submit-кнопка в футере связана атрибутом `form` (KTD13),
            поэтому Enter в полях тоже отправляет. `noValidate` — нативная валидация не нужна:
            длину PIN проверяет сам диалог. */}
        <form id={formId} onSubmit={handleSubmit} noValidate>
          <div className="container-fluid text-center">
            <div className="row align-items-start"><div className="col">{getMessage()}</div></div>
            <div className="row align-items-start">
              <div className="col text-end"><label htmlFor={`${SET_PIN_MODAL_ID}-pin-1`}>New PIN code:</label></div>
              <div className="col text-start"><InputPin ref={pin1Ref} id={`${SET_PIN_MODAL_ID}-pin-1`} name="pin-1" maxLength={PIN_LENGTH} value={pin1} autoFocus readOnly={isBusy} disabled={isBusy} onChange={handlePin1Change}></InputPin></div>
            </div>
            <div className="row align-items-start">
              <div className="col text-end"><label htmlFor={`${SET_PIN_MODAL_ID}-pin-2`}>Reenter PIN code:</label></div>
              <div className="col text-start"><InputPin ref={pin2Ref} id={`${SET_PIN_MODAL_ID}-pin-2`} name="pin-2" maxLength={PIN_LENGTH} value={pin2} readOnly={isBusy} disabled={isBusy} onChange={setPin2}></InputPin></div>
            </div>
          </div>
        </form>
      </Modal.Body>
      <Modal.Footer>
        <Button ref={submitBtnRef} type="submit" className="btn-primary" form={formId} disabled={isSubmitDisabled}>OK</Button>
        {/* Кнопка закрытия через data-API Bootstrap: клик → hide() инстанса контроллера → reason 'dismiss' (KTD21 рев.). */}
        <Button type="button" className="btn-secondary" data-bs-dismiss="modal">Cancel</Button>
      </Modal.Footer>
    </Modal>
  );
};

export default SetPinModal;