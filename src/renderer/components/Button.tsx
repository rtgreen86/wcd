import React, { forwardRef } from 'react';
import classNames from 'classnames';

// Подмножество функциональности Bootstrap-кнопки: базовые HTML-атрибуты кнопки
// (включая type, disabled, aria-*, data-*) пробрасываются через ButtonHTMLAttributes;
// оформление передаётся вызывающим кодом через className (вопрос 1).
export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {}

// Базовый класс 'btn' добавляется компонентом автоматически и не передаётся в className (вопрос 8).
export const getClassName = (className?: string) => classNames('btn', className);

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(({
  type = 'button',
  children,
  className,
  ...restProps
}: ButtonProps, ref) => {
  return <button ref={ref} type={type} className={getClassName(className)} {...restProps}>{children}</button>;
});

export default Button;
