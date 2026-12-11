import React from 'react';
import { ButtonProps, getClassName } from '../Button';

export const ModalButtonClose = ({
  type = 'button',
  children,
  className,
  ...restProps
}: ButtonProps) => (
  <button className={getClassName(className)} type={type} data-bs-dismiss="modal" {...restProps}>{children}</button>
);

export default ModalButtonClose;
