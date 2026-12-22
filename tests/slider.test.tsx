import * as React from 'react';
import { describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { Slider } from '@/design/primitives';
import type { FaderTone } from '@/design/primitives';

function Harness({
  initial = 50,
  min = 0,
  max = 100,
  step = 1,
  tone = 'hue',
  hideLabel = false,
  disabled = false,
}: {
  initial?: number;
  min?: number;
  max?: number;
  step?: number;
  tone?: FaderTone;
  hideLabel?: boolean;
  disabled?: boolean;
}) {
  const [value, setValue] = React.useState(initial);
  return (
    <Slider
      label="Hue shift"
      aria-label={hideLabel ? 'Hue shift' : undefined}
      hideLabel={hideLabel}
      tone={tone}
      value={value}
      min={min}
      max={max}
      step={step}
      format={(next) => `${Math.round(next)}%`}
      onValueChange={setValue}
      disabled={disabled}
    />
  );
}

describe('gradient fader', () => {
  it('renders the official fader rail, readout and accessible value', () => {
    render(<Harness />);
    const input = screen.getByRole('slider', { name: 'Hue shift' });
    expect(input).toHaveAttribute('type', 'range');
    expect(input).toHaveAttribute('aria-valuenow', '50');
    expect(input).toHaveAttribute('aria-valuetext', '50%');
    expect(input.closest('.kefe-fader')).toHaveAttribute('data-tone', 'hue');

    const head = input.closest('.kefe-fader')?.previousElementSibling as HTMLElement;
    expect(within(head).getByText('Hue shift')).toBeInTheDocument();
    expect(within(head).getByText('50%').tagName).toBe('OUTPUT');
  });

  it('steps with the keyboard and keeps values exact', () => {
    render(<Harness initial={0.37} min={0} max={1} step={0.01} />);
    const input = screen.getByRole('slider', { name: 'Hue shift' });
    fireEvent.keyDown(input, { key: 'ArrowRight' });
    expect(input).toHaveAttribute('aria-valuenow', '0.38');
    fireEvent.keyDown(input, { key: 'ArrowLeft' });
    fireEvent.keyDown(input, { key: 'ArrowLeft' });
    expect(input).toHaveAttribute('aria-valuenow', '0.36');
    fireEvent.keyDown(input, { key: 'End' });
    expect(input).toHaveAttribute('aria-valuenow', '1');
    fireEvent.keyDown(input, { key: 'Home' });
    expect(input).toHaveAttribute('aria-valuenow', '0');
  });

  it('keeps a hidden label accessible and honours disabled', () => {
    render(<Harness hideLabel disabled />);
    const input = screen.getByRole('slider', { name: 'Hue shift' });
    expect(input).toBeDisabled();
    expect(input.closest('.kefe-fader')).toHaveAttribute('data-disabled', 'true');
    expect(screen.queryByText('Hue shift')).toBeNull();
  });
});
