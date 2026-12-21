import * as React from 'react';
import * as TooltipPrimitive from '@radix-ui/react-tooltip';
import { cn } from '@/lib/cn';

export const TooltipProvider = TooltipPrimitive.Provider;

interface TooltipProps {
  label: string;
  children: React.ReactNode;
  side?: 'top' | 'bottom' | 'left' | 'right';
  shortcut?: string;
  disabled?: boolean;
}

/** Hover/focus tooltip. The trigger keeps its own accessible name. */
export function Tooltip({ label, children, side = 'top', shortcut, disabled }: TooltipProps) {
  if (disabled) return <>{children}</>;
  return (
    <TooltipPrimitive.Root delayDuration={450}>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipPrimitive.Portal>
        <TooltipPrimitive.Content
          side={side}
          sideOffset={6}
          collisionPadding={8}
          className={cn(
            'z-50 flex items-center gap-2 rounded-[var(--r-sm)] border border-[var(--border-strong)]',
            'bg-[var(--surface-3)] px-2 py-1 text-xs text-[var(--text-primary)] shadow-md',
            'animate-fade-in select-none',
          )}
        >
          {label}
          {shortcut ? (
            <kbd className="numeric rounded-[var(--r-xs)] border border-[var(--border-strong)] px-1 text-2xs text-[var(--text-tertiary)]">
              {shortcut}
            </kbd>
          ) : null}
        </TooltipPrimitive.Content>
      </TooltipPrimitive.Portal>
    </TooltipPrimitive.Root>
  );
}
