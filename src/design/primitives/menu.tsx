import * as React from 'react';
import * as DropdownMenuPrimitive from '@radix-ui/react-dropdown-menu';
import { cn } from '@/lib/cn';

export const DropdownMenu = DropdownMenuPrimitive.Root;
export const DropdownMenuTrigger = DropdownMenuPrimitive.Trigger;

export function DropdownMenuContent({
  className,
  sideOffset = 6,
  ...props
}: React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Content>) {
  return (
    <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.Content
        sideOffset={sideOffset}
        collisionPadding={8}
        className={cn(
          'z-50 min-w-44 overflow-hidden rounded-[var(--r-md)] border border-[var(--border-strong)]',
          'bg-[var(--surface-3)] p-1 shadow-md animate-fade-in',
          className,
        )}
        {...props}
      />
    </DropdownMenuPrimitive.Portal>
  );
}

interface DropdownItemProps extends React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Item> {
  icon?: React.ReactNode;
  destructive?: boolean;
  shortcut?: string;
}

export function DropdownMenuItem({
  className,
  icon,
  destructive,
  shortcut,
  children,
  ...props
}: DropdownItemProps) {
  return (
    <DropdownMenuPrimitive.Item
      className={cn(
        'relative flex cursor-default select-none items-center gap-2 rounded-[var(--r-sm)] px-2 py-1.5 text-sm outline-none',
        'text-[var(--text-primary)] data-[highlighted]:bg-[var(--surface-hover)]',
        'data-[disabled]:pointer-events-none data-[disabled]:opacity-45',
        destructive && 'text-[var(--danger)] data-[highlighted]:bg-[var(--danger-soft)]',
        className,
      )}
      {...props}
    >
      {icon ? <span className="flex size-3.5 shrink-0 items-center justify-center">{icon}</span> : null}
      <span className="flex-1 truncate">{children}</span>
      {shortcut ? (
        <span className="numeric text-2xs text-[var(--text-tertiary)]">{shortcut}</span>
      ) : null}
    </DropdownMenuPrimitive.Item>
  );
}

export function DropdownMenuSeparator({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Separator>) {
  return (
    <DropdownMenuPrimitive.Separator
      className={cn('my-1 h-px bg-[var(--border-subtle)]', className)}
      {...props}
    />
  );
}

export function DropdownMenuLabel({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof DropdownMenuPrimitive.Label>) {
  return (
    <DropdownMenuPrimitive.Label
      className={cn('px-2 py-1.5 text-2xs font-medium tracking-[var(--tracking-caps)] uppercase text-[var(--text-tertiary)]', className)}
      {...props}
    />
  );
}
