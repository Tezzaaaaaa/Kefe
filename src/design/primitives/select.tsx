import * as SelectPrimitive from '@radix-ui/react-select';
import { Check, ChevronDown } from 'lucide-react';
import { cn } from '@/lib/cn';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
  description?: string;
}

interface SelectProps {
  value: string;
  onValueChange: (value: string) => void;
  options: SelectOption[];
  placeholder?: string;
  'aria-label': string;
  id?: string;
  disabled?: boolean;
  className?: string;
  size?: 'sm' | 'md';
}

export function Select({
  value,
  onValueChange,
  options,
  placeholder = 'Select…',
  id,
  disabled,
  className,
  size = 'md',
  ...aria
}: SelectProps) {
  return (
    <SelectPrimitive.Root value={value || undefined} onValueChange={onValueChange} disabled={disabled}>
      <SelectPrimitive.Trigger
        id={id}
        aria-label={aria['aria-label']}
        className={cn(
          'flex w-full items-center justify-between gap-2 rounded-[var(--r-md)] border border-[var(--border-subtle)]',
          'bg-[var(--surface-2)] px-2.5 text-left text-sm text-[var(--text-primary)]',
          'transition-colors duration-[var(--duration-fast)] hover:border-[var(--border-strong)]',
          'data-[state=open]:border-[var(--border-strong)] disabled:pointer-events-none disabled:opacity-50',
          size === 'sm' ? 'h-[26px] text-xs' : 'h-[var(--control-h)]',
          className,
        )}
      >
        <SelectPrimitive.Value placeholder={placeholder} />
        <SelectPrimitive.Icon asChild>
          <ChevronDown className="size-3.5 shrink-0 text-[var(--text-tertiary)]" aria-hidden="true" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={4}
          className={cn(
            'z-50 max-h-72 min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-[var(--r-md)]',
            'border border-[var(--border-strong)] bg-[var(--surface-3)] p-1 shadow-md animate-fade-in',
          )}
        >
          <SelectPrimitive.Viewport>
            {options.map((option) => (
              <SelectPrimitive.Item
                key={option.value}
                value={option.value}
                disabled={option.disabled}
                className={cn(
                  'relative flex w-full select-none items-center gap-2 rounded-[var(--r-sm)] py-1.5 pr-8 pl-2 text-sm',
                  'text-[var(--text-primary)] outline-none data-[highlighted]:bg-[var(--surface-hover)]',
                  'data-[disabled]:pointer-events-none data-[disabled]:opacity-45',
                )}
              >
                <div className="min-w-0">
                  <SelectPrimitive.ItemText>{option.label}</SelectPrimitive.ItemText>
                  {option.description ? (
                    <p className="truncate text-2xs text-[var(--text-tertiary)]">{option.description}</p>
                  ) : null}
                </div>
                <SelectPrimitive.ItemIndicator className="absolute right-2">
                  <Check className="size-3.5" aria-hidden="true" />
                </SelectPrimitive.ItemIndicator>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
