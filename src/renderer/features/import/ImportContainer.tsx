import { ReactNode } from 'react';
import { Button } from '../../components/Button';
import { importData } from '@renderer/services/data-service';

type Props = {
  children: (props: { execImport: () => void, canImport: boolean }) => ReactNode;
}

export function ImportContainer({ children }: Props) {
  const execImport = async () => {
    const result = await importData();
    console.log('Imports resturns ', result);
  };

  return <>{children({ execImport, canImport: true })}</>;
}

export default ImportContainer;
