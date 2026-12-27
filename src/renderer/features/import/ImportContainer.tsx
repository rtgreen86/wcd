import { ReactNode } from 'react';
import { importData } from '@renderer/services/data-service';
import { useDispatch } from '../../hooks';
import { marksSet } from '../../actions/action-creators';
import type { Marks } from '../../state/state';

type Props = {
  children: (props: { execImport: () => void, canImport: boolean }) => ReactNode;
}

/** Минимальная проверка конверта экспорта (решение Q5 плана): корректный JSON, `type === 'WCE'`, поле `version`. */
function isExportFile(value: unknown): value is { version: unknown; data: Marks } {
  return typeof value === 'object' && value !== null
    && (value as { type?: unknown }).type === 'WCE'
    && 'version' in value;
}

/**
 * Контейнер импорта (план `doc/planes/done/2026-12-19-export.md`): получает сериализованный JSON
 * файла из `ImportController`, разбирает его и дописывает marks в стор (union через `marks/set`,
 * не замена) — сохранение автоматически выполняет `CalendarContainer` по флагу `isDirty`.
 * Пользователю об успехе/ошибке не сообщаем — сообщения только в консоль.
 */
export function ImportContainer({ children }: Props) {
  const dispatch = useDispatch();

  const execImport = async () => {
    try {
      const result = await importData();
      // Явная проверка вместо narrowing по литералу `success`: без strictNullChecks
      // TS не сужает union-типы (см. соглашение об ошибках в `@shared/types/ipc`).
      if (result.success === false) {
        console.error('Import failed:', result.message);
        return;
      }

      const parsed: unknown = JSON.parse(result.data);
      if (!isExportFile(parsed)) {
        console.error('Import error: unexpected file format, expected type "WCE" with version.');
        return;
      }

      dispatch(marksSet(parsed.data));
    } catch (error) {
      console.error('Import error:', error);
    }
  };

  return <>{children({ execImport, canImport: true })}</>;
}

export default ImportContainer;
