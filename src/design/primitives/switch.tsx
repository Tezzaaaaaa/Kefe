import * as React from 'react';
import * as SwitchPrimitive from '@radix-ui/react-switch';
import { cn } from '@/lib/cn';

interface SwitchProps {
  id?: string;
  label: string;
  description?: string;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  disabled?: boolean;
  className?: string;
}

/** Toggle row: label + optional description on the left, switch on the right. */
export function Switch({
  id,
  label,
  description,
  checked,
  onCheckedChange,
  disabled,
  className,
}: SwitchProps) {
  const generatedId = React.useId();
  const switchId = id ?? generatedId;
  return (
    <div className={cn('flex items-start justify-between gap-3 py-0.5', className)}>
      <div className="min-w-0">
        <label htmlFor={switchId} className="block text-xs font-medium text-[var(--text-primary)]">
          {label}
        </label>
        {description ? (
          <p className="mt-0.5 text-2xs leading-snug text-[var(--text-tertiary)]">{description}</p>
        ) : null}
      </div>
      <SwitchPrimitive.Root
        id={switchId}
        checked={checked}
        disabled={disabled}
        onCheckedChange={onCheckedChange}
        className={cn(
          'relative mt-0.5 h-[18px] w-[30px] shrink-0 rounded-full border border-[var(--border-strong)]',
          'bg-[var(--surface-3)] transition-colors duration-[var(--duration-fast)]',
          'data-[state=checked]:border-transparent data-[state=checked]:bg-[var(--text-primary)]',
          'disabled:opacity-45',
        )}
      >
        <SwitchPrimitive.Thumb
          className={cn(
            'block size-3 translate-x-[2px] rounded-full bg-[var(--text-secondary)] shadow-sm',
            'transition-transform duration-[var(--duration-fast)]',
            'data-[state=checked]:translate-x-[14px] data-[state=checked]:bg-[var(--surface-1)]',
          )}
        />
      </SwitchPrimitive.Root>
    </div>
  );
}
