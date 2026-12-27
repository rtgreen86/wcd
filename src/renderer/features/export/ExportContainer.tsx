import { ReactNode } from 'react';
import packageInfo from '../../../../package.json';
import { exportData } from '@renderer/services/data-service';
import { useStore } from '../../hooks';

type Props = {
  children: (props: { execExport: () => void, canExport: boolean }) => ReactNode;
}

/**
 * Контейнер экспорта (план `doc/planes/done/2026-12-19-export.md`): собирает из marks стора
 * конверт `{ type: 'WCE', version, data }`, сериализует его и отправляет через renderer-сервис
 * в `ExportController`. Пользователю об успехе/ошибке не сообщаем — сообщения только в консоль.
 */
export function ExportContainer({ children }: Props) {
  const store = useStore();

  const execExport = async () => {
    try {
      // Токен пока формальный (решение Q1 плана): настоящая защита — Follow Ups.
      const payload = {
        token: 'token',
        data: JSON.stringify({ type: 'WCE', version: packageInfo.version, data: store.marks }),
      };
      const result = await exportData(payload);
      // Явная проверка вместо narrowing по литералу `success`: без strictNullChecks
      // TS не сужает union-типы (см. соглашение об ошибках в `@shared/types/ipc`).
      if (result.success === false) {
        console.error('Export failed:', result.message);
      }
    } catch (error) {
      console.error('Export error:', error);
    }
  };

  return <>{children({execExport, canExport: true})}</>;
}

export default ExportContainer;
