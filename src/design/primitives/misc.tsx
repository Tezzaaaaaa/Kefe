import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/cn';

/* ------------------------------------------------------------------ badge */

const badgeVariants = cva(
  'inline-flex items-center gap-1 rounded-[var(--r-full)] border px-1.5 py-0.5 text-2xs font-medium whitespace-nowrap',
  {
    variants: {
      tone: {
        neutral: 'border-[var(--border-subtle)] bg-[var(--surface-2)] text-[var(--text-secondary)]',
        outline: 'border-[var(--border-strong)] bg-transparent text-[var(--text-secondary)]',
        brand: 'border-transparent bg-[var(--brand-soft)] text-[var(--brand)]',
        success: 'border-transparent bg-[var(--success-soft)] text-[var(--success)]',
        warning: 'border-transparent bg-[var(--warning-soft)] text-[var(--warning)]',
        danger: 'border-transparent bg-[var(--danger-soft)] text-[var(--danger)]',
        info: 'border-transparent bg-[var(--info-soft)] text-[var(--info)]',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, tone, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}

/* ------------------------------------------------------------------- card */

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'rounded-[var(--r-lg)] border border-[var(--border-subtle)] bg-[var(--surface-1)]',
        className,
      )}
      {...props}
    />
  );
}

const panelVariants = cva('flex min-h-0 flex-col bg-[var(--surface-1)]', {
  variants: {
    tone: {
      default: 'bg-[var(--surface-1)]',
      raised: 'bg-[var(--surface-2)]',
      inset: 'bg-[var(--surface-inset)]',
    },
  },
  defaultVariants: { tone: 'default' },
});

export interface PanelProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof panelVariants> {}

export function Panel({ className, tone, ...props }: PanelProps) {
  return <div className={cn(panelVariants({ tone }), className)} {...props} />;
}

/* --------------------------------------------------------------- feedback */

export function Spinner({ className, label = 'Loading' }: { className?: string; label?: string }) {
  return (
    <span role="status" aria-label={label} className="inline-flex">
      <Loader2 className={cn('size-4 animate-spin text-[var(--text-tertiary)]', className)} aria-hidden="true" />
    </span>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn('animate-pulse rounded-[var(--r-sm)] bg-[var(--surface-3)]', className)}
    />
  );
}

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
  compact?: boolean;
}

export function EmptyState({ icon, title, description, action, className, compact }: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center rounded-[var(--r-lg)] border border-dashed border-[var(--border-strong)] text-center',
        compact ? 'gap-2 px-4 py-6' : 'gap-3 px-6 py-12',
        className,
      )}
    >
      {icon ? (
        <div className="flex size-9 items-center justify-center rounded-[var(--r-md)] bg-[var(--surface-3)] text-[var(--text-secondary)]">
          {icon}
        </div>
      ) : null}
      <div className="grid gap-1">
        <p className="text-sm font-medium text-[var(--text-primary)]">{title}</p>
        {description ? (
          <p className="mx-auto max-w-sm text-xs leading-relaxed text-[var(--text-tertiary)]">{description}</p>
        ) : null}
      </div>
      {action ? <div className="mt-1">{action}</div> : null}
    </div>
  );
}

export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        'numeric inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[var(--r-xs)] border border-[var(--border-strong)] bg-[var(--surface-2)] px-1 text-2xs text-[var(--text-tertiary)]',
        className,
      )}
    >
      {children}
    </kbd>
  );
}

export function StatusDot({ tone = 'neutral', pulse }: { tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'brand'; pulse?: boolean }) {
  const colour =
    tone === 'success'
      ? 'var(--success)'
      : tone === 'warning'
        ? 'var(--warning)'
        : tone === 'danger'
          ? 'var(--danger)'
          : tone === 'brand'
            ? 'var(--brand)'
            : 'var(--text-tertiary)';
  return (
    <span className="relative inline-flex size-2 shrink-0" aria-hidden="true">
      {pulse ? (
        <span
          className="absolute inset-0 animate-ping rounded-full opacity-60"
          style={{ backgroundColor: colour }}
        />
      ) : null}
      <span className="relative size-2 rounded-full" style={{ backgroundColor: colour }} />
    </span>
  );
}

export function ProgressBar({
  value,
  max = 100,
  label,
  className,
  indeterminate,
}: {
  value: number;
  max?: number;
  label?: string;
  className?: string;
  indeterminate?: boolean;
}) {
  const pct = Math.max(0, Math.min(100, (value / max) * 100));
  return (
    <div
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={indeterminate ? undefined : Math.round(pct)}
      className={cn('h-1 w-full overflow-hidden rounded-[var(--r-full)] bg-[var(--surface-3)]', className)}
    >
      <div
        className={cn(
          'h-full rounded-[var(--r-full)] bg-[var(--text-primary)] transition-[width] duration-150 ease-linear',
          indeterminate && 'w-1/3 animate-pulse',
        )}
        style={indeterminate ? undefined : { width: `${pct}%` }}
      />
    </div>
  );
}

export function Toolbar({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      role="toolbar"
      className={cn('flex flex-wrap items-center gap-1.5', className)}
      {...props}
    />
  );
}
