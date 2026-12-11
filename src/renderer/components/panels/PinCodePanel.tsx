import { useState, useEffect } from 'react';
import { checkPinExists } from '../../api';
import Button from '../Button';
import { SetPinModal, DeletePinModal } from '../modals';

export const PinCodePanel = () => {
  const [loading, setLoading] = useState(true);
  const [pinExist, setPinExist] = useState(false);
  const [error, setError] = useState('');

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
      { isSetPinVisible && <Button className="btn-outline-dark" data-bs-toggle="modal" data-bs-target="#modal-set-pin">Set PIN</Button> }
      { isDeletePinVisible && <Button className="btn-danger" data-bs-toggle="modal" data-bs-target="#modal-delete-pin">Delete PIN</Button> }
      <DeletePinModal id="modal-delete-pin" onSuccess={handleSuccessPinRemoved} />
      <SetPinModal id="modal-set-pin" onSuccess={handleSuccessPinSet} onFail={handleFailPinSet} />
    </section>
  );
}
