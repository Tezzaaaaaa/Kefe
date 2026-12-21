import * as React from 'react';
import * as TabsPrimitive from '@radix-ui/react-tabs';
import { cn } from '@/lib/cn';

export const Tabs = TabsPrimitive.Root;

interface TabsListProps extends React.ComponentPropsWithoutRef<typeof TabsPrimitive.List> {
  variant?: 'underline' | 'pill';
}

export function TabsList({ className, variant = 'underline', ...props }: TabsListProps) {
  return (
    <TabsPrimitive.List
      className={cn(
        variant === 'underline'
          ? 'flex w-full items-stretch gap-0 overflow-x-auto border-b border-[var(--border-subtle)] scrollbar-none'
          : 'inline-flex items-center gap-0.5 rounded-[var(--r-md)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-0.5',
        className,
      )}
      {...props}
    />
  );
}

interface TabsTriggerProps extends React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger> {
  variant?: 'underline' | 'pill';
}

export function TabsTrigger({ className, variant = 'underline', ...props }: TabsTriggerProps) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        'inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap text-sm font-medium transition-colors duration-[var(--duration-fast)]',
        'disabled:pointer-events-none disabled:opacity-45',
        variant === 'underline'
          ? cn(
              'relative -mb-px h-10 border-b-2 border-transparent px-3 text-[var(--text-tertiary)]',
              'hover:text-[var(--text-primary)]',
              'data-[state=active]:border-[var(--text-primary)] data-[state=active]:text-[var(--text-primary)]',
            )
          : cn(
              'h-[28px] rounded-[var(--r-sm)] px-2.5 text-xs text-[var(--text-tertiary)]',
              'hover:text-[var(--text-primary)]',
              'data-[state=active]:bg-[var(--surface-3)] data-[state=active]:text-[var(--text-primary)] data-[state=active]:shadow-xs',
            ),
        className,
      )}
      {...props}
    />
  );
}

export function TabsContent({
  className,
  ...props
}: React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>) {
  return <TabsPrimitive.Content className={cn('outline-none', className)} {...props} />;
}
