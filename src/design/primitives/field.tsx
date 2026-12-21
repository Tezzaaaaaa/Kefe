import * as React from 'react';
import { cn } from '@/lib/cn';

const controlBase =
  'w-full rounded-[var(--r-md)] border border-[var(--border-subtle)] bg-[var(--surface-2)] ' +
  'text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] ' +
  'transition-colors duration-[var(--duration-fast)] ' +
  'hover:border-[var(--border-strong)] focus:border-[var(--border-strong)] ' +
  'disabled:opacity-50 disabled:pointer-events-none';

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  function Input({ className, ...props }, ref) {
    return (
      <input
        ref={ref}
        className={cn(controlBase, 'h-[var(--control-h)] px-2.5 text-sm', className)}
        {...props}
      />
    );
  },
);

export const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.TextareaHTMLAttributes<HTMLTextAreaElement>
>(function Textarea({ className, ...props }, ref) {
  return (
    <textarea
      ref={ref}
      className={cn(controlBase, 'min-h-24 resize-y px-2.5 py-2 text-sm leading-relaxed', className)}
      {...props}
    />
  );
});

interface FieldProps {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
  className?: string;
  /** Right-aligned content in the label row, e.g. a live value. */
  aside?: React.ReactNode;
}

export function Field({ label, htmlFor, hint, error, children, className, aside }: FieldProps) {
  const hintId = htmlFor ? `${htmlFor}-hint` : undefined;
  return (
    <div className={cn('grid gap-1.5', className)}>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor={htmlFor} className="text-xs font-medium text-[var(--text-secondary)]">
          {label}
        </label>
        {aside}
      </div>
      {children}
      {error ? (
        <p role="alert" className="text-xs text-[var(--danger)]">
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} className="text-xs text-[var(--text-tertiary)]">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** Small, dense section label used through the inspector. */
export function SectionLabel({
  children,
  aside,
  className,
  as: Heading = 'h3',
}: {
  children: React.ReactNode;
  aside?: React.ReactNode;
  className?: string;
  /** Heading level for the label; defaults to h3 beneath a page or step title. */
  as?: 'h2' | 'h3';
}) {
  return (
    <div className={cn('flex items-center justify-between gap-2', className)}>
      <Heading className="eyebrow">{children}</Heading>
      {aside}
    </div>
  );
}

export function Divider({ className }: { className?: string }) {
  return <div role="separator" className={cn('h-px w-full bg-[var(--border-subtle)]', className)} />;
}
