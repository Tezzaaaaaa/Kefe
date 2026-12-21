import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/cn';
import { Tooltip } from './tooltip';

const buttonVariants = cva(
  'relative inline-flex select-none items-center justify-center gap-1.5 whitespace-nowrap font-medium transition-[background-color,color,border-color,opacity] duration-[var(--duration-fast)] disabled:pointer-events-none disabled:opacity-45',
  {
    variants: {
      variant: {
        primary:
          'bg-[var(--text-primary)] text-[var(--text-inverse)] shadow-xs hover:opacity-88 active:opacity-80',
        secondary:
          'border border-[var(--border-subtle)] bg-[var(--surface-3)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)] active:bg-[var(--surface-active)]',
        outline:
          'border border-[var(--border-strong)] bg-transparent text-[var(--text-primary)] hover:bg-[var(--surface-2)] active:bg-[var(--surface-3)]',
        ghost:
          'bg-transparent text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)] active:bg-[var(--surface-3)]',
        danger:
          'border border-transparent bg-[var(--danger-solid)] text-[var(--brand-contrast)] hover:bg-[var(--danger-solid-hover)]',
        brand:
          'border border-transparent bg-[var(--brand-solid)] text-[var(--brand-contrast)] hover:bg-[var(--brand-solid-hover)]',
        link: 'bg-transparent text-[var(--text-primary)] underline decoration-[var(--border-strong)] underline-offset-4 hover:decoration-current',
      },
      size: {
        sm: 'h-[26px] rounded-[var(--r-sm)] px-2 text-xs',
        md: 'h-[var(--control-h)] rounded-[var(--r-md)] px-2.5 text-sm',
        lg: 'h-[var(--control-h-lg)] rounded-[var(--r-md)] px-3.5 text-base',
        icon: 'size-[var(--control-h)] rounded-[var(--r-md)]',
        'icon-sm': 'size-[26px] rounded-[var(--r-sm)]',
      },
    },
    defaultVariants: { variant: 'secondary', size: 'md' },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  loading?: boolean;
  /** Shown in place of the label while loading; keeps width stable. */
  loadingLabel?: string;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, loading = false, loadingLabel, children, disabled, type = 'button', ...rest },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      {...rest}
    >
      {loading ? (
        <>
          <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
          <span>{loadingLabel ?? children}</span>
        </>
      ) : (
        children
      )}
    </button>
  );
});

export interface IconButtonProps extends Omit<ButtonProps, 'children' | 'size'> {
  /** Accessible name, also used as the tooltip label. */
  label: string;
  icon: React.ReactNode;
  shortcut?: string;
  tooltipSide?: 'top' | 'bottom' | 'left' | 'right';
  size?: 'sm' | 'md' | 'icon' | 'icon-sm';
}

export const IconButton = React.forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, icon, shortcut, tooltipSide = 'bottom', variant = 'ghost', size = 'icon', className, ...rest },
  ref,
) {
  return (
    <Tooltip label={label} shortcut={shortcut} side={tooltipSide}>
      <Button
        ref={ref}
        variant={variant}
        size={size}
        aria-label={label}
        className={cn('shrink-0', className)}
        {...rest}
      >
        {icon}
      </Button>
    </Tooltip>
  );
});

export { buttonVariants };
