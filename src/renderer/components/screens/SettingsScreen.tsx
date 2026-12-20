import BackPanel from '../back-panel';
import packageInfo from '../../../../package.json';
import { PinCodePanel } from '../panels';
import { wipeMarks } from '../../api';
import ExportContainer from '../../features/export/ExportContainer';
import ImportContainer from '../../features/import/ImportContainer';
import { Button } from '../../components/Button';
import { useTranslation } from 'react-i18next';

export default function SettingsScreen() {
  const { t } = useTranslation();

  const handleWipe = () => {
    wipeMarks('token');
  };

  return (
    <>
      <BackPanel />
      <main>
        <h1>Настройки</h1>
        <PinCodePanel />

        <section style={{ display: 'none' }}>
          <form>
            <section>
              <h2>Цикл</h2>
              <input type="radio" id="period-auto-detect" name="period-type" /><label htmlFor="period-auto-detect">Автоматическое определение</label><br />
              <input type="radio" id="period-manual" name="period-type" /><label htmlFor="period-manual">Вручную</label> (<label htmlFor="period">дней в цикле:</label> <input type="number" id="period" />)<br />
            </section>
            <br /><input type="submit" value="Сохранить" />
          </form>
        </section>

        <section>
          <h2>{t("Import and Export")}</h2>
          <ImportContainer>
            {({ execImport, canImport }) => <Button className="btn-light" onClick={execImport} disabled={!canImport}>{t("Import")}</Button>}
          </ImportContainer>&nbsp;
          <ExportContainer>
            {({execExport, canExport}) => <Button className="btn-light" onClick={execExport} disabled={!canExport}>{t('Export')}</Button>}
          </ExportContainer>&nbsp;
          {/* Временный плейсхолдер — перевод на компонент Button вне рамок задачи */}
          <button onClick={handleWipe} disabled>Wipe</button>
        </section>

        <section>
          <h1>О программе</h1>
          <p>{packageInfo.productName}<br />Версия {packageInfo.version}<br />{packageInfo.description}</p>
        </section>
      </main>
    </>
  );
}
