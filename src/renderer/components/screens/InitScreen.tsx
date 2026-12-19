import './InitScreen.css';

import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { init } from '../../api';
import i18n from '@shared/translations';
import { Spinner } from '@renderer/components/Spinner';

export default function InitScreen() {
  const initialized = useState(false);
  const [message, setMessage] = useState('');

  const [isSuccess, setSuccess] = useState(false);

  const handleError = (error: unknown) => {
    if (error instanceof Error)
      setMessage(`Initialization failed. ${error.message}`);
    else if (typeof error === 'string')
      setMessage(`Initialization failed. ${error}`);
    else setMessage('Initialization failed.');
  };

  const handleSuccess = () => {
    setSuccess(true);
    setMessage('');
  };

  const initAsync = async () => {
    const systemLocale = await window.electronAPI.getSystemLocale();
    i18n.changeLanguage(systemLocale);
    setMessage(i18n.t('Initializing the application...'));

    const result = await init();
    if (!result) {
      handleError('Main process returns empty result.');
      return;
    }
    if (result.status === 'fail') {
      handleError(result.payload);
      return;
    }
    handleSuccess();
  };

  useState(() => {
    initAsync();
  });

  if (isSuccess) {
    return <Navigate to="/app" replace />;
  }

  return (
    <main id="init-screen">
      <Spinner stop={!initialized} />
      <div className="message">{message}</div>
    </main>
  );
}
