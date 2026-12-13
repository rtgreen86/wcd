import { useState, useEffect } from 'react';
import { checkPinExists } from '../../api';
import Button from '../Button';
import { SetPinModal, DeletePinModal, SET_PIN_MODAL_ID, DELETE_PIN_MODAL_ID } from '../modals';
import { useModalDialog } from '../Modal';

export const PinCodePanel = () => {
  const [loading, setLoading] = useState(true);
  const [pinExist, setPinExist] = useState(false);
  const [error, setError] = useState('');

  // Вызов диалогов — через хук по ключу реестра; data-атрибуты Bootstrap здесь не
  // используются (KTD21): открытие программное, результат наблюдения — из промиса `prompt()`.
  const setPinDialog = useModalDialog<boolean>(SET_PIN_MODAL_ID);
  const deletePinDialog = useModalDialog<boolean>(DELETE_PIN_MODAL_ID);

  async function checkPinCode() {
    try {
      const exist = await checkPinExists();
      setPinExist(exist);
      setLoading(false);
    } catch (err) {
      if (err instanceof Error) setError(err.message);
      else setError('Unexpected error.');
    }
  }

  function handleSuccessPinSet() {
    setError('');
    setPinExist(true);
  }

  function handleFailPinSet() {
    setError('An error occurred while setting the code.');
  }

  function handleSuccessPinRemoved() {
    setError('');
    setPinExist(false);
  }

  async function handleSetPin() {
    try {
      // Успех закрывает диалог значением `true`, сбой запроса — формой `{ ok: false, reason: 'error' }`
      // (R8/Q3); отмена (`dismiss`) ничего не меняет. Проверка через `'data' in result` вместо
      // `result.ok`: в конфигурации проекта нет strictNullChecks, и без него TypeScript не
      // сужает союзы по булевым литералам-дискриминантам (KTD-quirk, воспроизведён изолированно).
      const result = await setPinDialog.prompt();
      if ('data' in result) handleSuccessPinSet();
      else if (result.reason === 'error') handleFailPinSet();
    } catch {
      // Реджект возможен только в исключительных случаях (KTD23/KTD24) — молча игнорируем.
    }
  }

  async function handleDeletePin() {
    try {
      const result = await deletePinDialog.prompt();
      if ('data' in result) handleSuccessPinRemoved();
      // Неверный PIN обработан самим диалогом (inline-ошибка, окно остаётся открытым).
    } catch {
      // См. выше.
    }
  }

  function getMessage() {
    if (loading) return 'Please wait...';
    if (error) return error;
    if (pinExist) return 'Your application data protected by PIN code.';
    return 'You can protect your application data by settings PIN code.';
  }

  useEffect(() => { checkPinCode(); }, []);

  const isSetPinVisible = !loading && !error && !pinExist;
  const isDeletePinVisible = !loading && !error && pinExist;

  return (
    <section>
      <h5>PIN code</h5>
      <p>{ getMessage() }</p>
      { isSetPinVisible && <Button className="btn-outline-dark" onClick={handleSetPin}>Set PIN</Button> }
      { isDeletePinVisible && <Button className="btn-danger" onClick={handleDeletePin}>Delete PIN</Button> }
      <DeletePinModal />
      <SetPinModal />
    </section>
  );
}