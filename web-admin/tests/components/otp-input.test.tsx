import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { OtpInput, sanitizeDigits } from '@/components/common/OtpInput';

afterEach(cleanup);

function Harness({ initial = '' }: { initial?: string }) {
  const [v, setV] = useState(initial);
  return (
    <>
      <OtpInput value={v} onChange={setV} label="Share code" idPrefix="t" />
      <output data-testid="out">{v}</output>
    </>
  );
}
const box = (i: number) => screen.getByTestId(`t-${i}`) as HTMLInputElement;
const out = () => screen.getByTestId('out').textContent;

describe('OtpInput', () => {
  it('sanitizes to digits and clamps length', () => {
    expect(sanitizeDigits('12-34 56789', 6)).toBe('123456');
    expect(sanitizeDigits('abc', 6)).toBe('');
  });

  it('renders six labelled boxes and types digit by digit (non-digits ignored)', () => {
    render(<Harness />);
    expect(screen.getAllByRole('textbox')).toHaveLength(6);
    fireEvent.change(box(0), { target: { value: '4' } });
    fireEvent.change(box(1), { target: { value: 'x' } });
    fireEvent.change(box(1), { target: { value: '7' } });
    expect(out()).toBe('47');
  });

  it('paste fills every box', () => {
    render(<Harness />);
    fireEvent.paste(box(0), { clipboardData: { getData: () => ' 123-456 ' } });
    expect(out()).toBe('123456');
    expect(box(5).value).toBe('6');
  });

  it('backspace clears the current digit, then steps back and clears the previous one', () => {
    render(<Harness initial="12" />);
    fireEvent.keyDown(box(1), { key: 'Backspace' });
    expect(out()).toBe('1');
    fireEvent.keyDown(box(1), { key: 'Backspace' }); // empty -> clears box 0
    expect(out()).toBe('');
  });
});
