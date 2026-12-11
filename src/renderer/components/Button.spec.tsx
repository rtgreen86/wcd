import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';

import Button from './Button';

describe('Button', () => {
  test('рендерит нативный <button> с базовым классом btn', () => {
    render(<Button>Label</Button>);
    const button = screen.getByRole('button', { name: 'Label' });
    expect(button.tagName).toBe('BUTTON');
    expect(button).toHaveClass('btn');
  });

  test('переданный className сливается с базовыми классами, а не перезаписывает их', () => {
    render(<Button className="btn-primary">Go</Button>);
    const button = screen.getByRole('button', { name: 'Go' });
    // регресс на известный баг: {...restProps} затирал вычисленный className
    expect(button).toHaveClass('btn');
    expect(button).toHaveClass('btn-primary');
  });

  test('type по умолчанию "button"; явные значения пробрасываются', () => {
    render(<Button>Default</Button>);
    expect(screen.getByRole('button', { name: 'Default' })).toHaveAttribute('type', 'button');

    render(<Button type="submit">Submit</Button>);
    expect(screen.getByRole('button', { name: 'Submit' })).toHaveAttribute('type', 'submit');

    render(<Button type="reset">Reset</Button>);
    expect(screen.getByRole('button', { name: 'Reset' })).toHaveAttribute('type', 'reset');
  });

  test('disabled доходит до атрибута нативной кнопки', () => {
    render(<Button disabled>Off</Button>);
    expect(screen.getByRole('button', { name: 'Off' })).toBeDisabled();
  });

  test('onClick вызывается с событием', () => {
    const onClick = jest.fn();
    render(<Button onClick={onClick}>Click me</Button>);
    fireEvent.click(screen.getByRole('button', { name: 'Click me' }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onClick.mock.calls[0][0].type).toBe('click');
  });

  test('ref прокидывается на нативный <button>; focus() работает', () => {
    const ref = React.createRef<HTMLButtonElement>();
    render(<Button ref={ref}>Focus</Button>);
    const button = screen.getByRole('button', { name: 'Focus' });
    expect(ref.current).toBe(button);
    ref.current?.focus();
    expect(document.activeElement).toBe(button);
  });

  test('children с иконкой рендерятся как есть; произвольные атрибуты проходят через spread', () => {
    render(
      <Button aria-label="Close dialog" data-bs-target="#modal-x">
        <i className="material-icons">close</i>
      </Button>
    );
    const button = screen.getByRole('button', { name: 'Close dialog' });
    expect(button).toHaveAttribute('aria-label', 'Close dialog');
    expect(button).toHaveAttribute('data-bs-target', '#modal-x');
    const icon = button.querySelector('.material-icons');
    expect(icon).toBeInTheDocument();
    expect(icon?.textContent).toBe('close');
  });
});
