import { useEffect, useRef } from 'react';
import Button, { ButtonProps } from './Button';

interface ModalToggleButtonProps extends ButtonProps {
  target: `#${string}`,
  onApply?: (formData: CustomEvent<FormData>) => void;
}

export const ModalToggleButton = ({
  target,
  children,
  onApply = () => undefined,
  ...restProps
}: ModalToggleButtonProps) => {
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const handleApply = (event: Event) => {
      onApply(event as CustomEvent<FormData>);
    };

    if (buttonRef.current) {
      buttonRef.current.addEventListener('apply.modal', handleApply);
    }
    return () => {
      if (buttonRef.current) {
        buttonRef.current.removeEventListener('apply.modal', handleApply);
      }
    };
  }, [onApply]);

  return <Button ref={buttonRef} data-bs-toggle="modal" data-bs-target={target} {...restProps}>{ children }</Button>
}

export default ModalToggleButton;
