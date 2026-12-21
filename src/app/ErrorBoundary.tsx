import * as React from 'react';
import { RefreshCw, TriangleAlert } from 'lucide-react';
import { Button } from '@/design/primitives';

interface State {
  error: Error | null;
}

/**
 * Last-resort boundary. A render failure must never leave a blank screen
 * without an explanation or a way out.
 */
export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[kefe] Unhandled render error', error, info.componentStack);
  }

  override render(): React.ReactNode {
    if (!this.state.error) return this.props.children;
    return (
      <div className="flex min-h-dvh items-center justify-center bg-[var(--bg-app)] p-6">
        <div className="w-full max-w-lg rounded-[var(--r-lg)] border border-[var(--border-strong)] bg-[var(--surface-1)] p-6">
          <div className="mb-4 flex size-10 items-center justify-center rounded-[var(--r-md)] bg-[var(--danger-soft)] text-[var(--danger)]">
            <TriangleAlert className="size-5" aria-hidden="true" />
          </div>
          <h1 className="text-lg font-semibold text-[var(--text-primary)]">Kefe Studio stopped unexpectedly</h1>
          <p className="mt-1.5 text-sm leading-relaxed text-[var(--text-secondary)]">
            Your saved projects are stored in this browser and are unaffected. Reload to continue; if the
            problem persists, the details below can help diagnose it.
          </p>
          <pre className="mt-4 max-h-40 overflow-auto rounded-[var(--r-sm)] border border-[var(--border-subtle)] bg-[var(--surface-inset)] p-3 text-xs text-[var(--text-secondary)]">
            {this.state.error.message}
          </pre>
          <div className="mt-5 flex gap-2">
            <Button variant="primary" onClick={() => window.location.reload()}>
              <RefreshCw className="size-3.5" aria-hidden="true" />
              Reload studio
            </Button>
            <Button variant="ghost" onClick={() => this.setState({ error: null })}>
              Try again
            </Button>
          </div>
        </div>
      </div>
    );
  }
}
