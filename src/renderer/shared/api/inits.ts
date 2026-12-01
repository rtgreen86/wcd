import i18n from '@shared/translations';

export async function initLocale() {
  const locale = await window.electronAPI.getSystemLocale();
  await i18n.changeLanguage(locale);
  return locale;
}

export function initApp({ locale }: { locale: string }) {
  return window.electronAPI.dispatch({
    endpoint: 'app:init',
    payload: { locale },
  });
};
