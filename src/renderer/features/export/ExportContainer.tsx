import { ReactNode } from 'react';
import { exportData } from '@renderer/services/data-service';

type Props = {
  children: (props: { execExport: () => void, canExport: boolean }) => ReactNode;
}

export function ExportContainer({ children }: Props) {
    const execExport = async () => {
      const result = await exportData({ token: 'token', data: '{}' });
      console.log('Export returns', result);
    };

  return <>{children({execExport, canExport: true})}</>;
}

export default ExportContainer;
