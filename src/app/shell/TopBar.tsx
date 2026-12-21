import * as React from 'react';
import { ChevronRight, Menu, Moon, Search, Sun } from 'lucide-react';
import { Button, IconButton, Kbd, Tooltip, useToast } from '@/design/primitives';
import { usePreferences } from '@/app/preferences';
import { ROUTE_TITLES, navigate, type Route } from '@/app/router';
import { cn } from '@/lib/cn';

interface TopBarProps {
  route: Route;
  onOpenPalette: () => void;
  onOpenMobileNav: () => void;
}

export function TopBar({ route, onOpenPalette, onOpenMobileNav }: TopBarProps) {
  const { theme, setTheme } = usePreferences();
  const { toast } = useToast();
  const title = ROUTE_TITLES[route.name];

  const [isMac, setIsMac] = React.useState(true);
  React.useEffect(() => {
    const platform =
      (navigator as Navigator & { userAgentData?: { platform?: string } }).userAgentData?.platform ??
      navigator.platform ??
      '';
    setIsMac(!/win|linux/i.test(platform));
  }, []);

  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    toast({ title: `${next === 'dark' ? 'Dark' : 'Light'} appearance`, duration: 1800 });
  };

  return (
    <header className="flex h-[var(--topbar-h)] shrink-0 items-center gap-2 border-b border-[var(--border-subtle)] bg-[var(--surface-1)] px-3 sm:px-4">
      <IconButton
        label="Open navigation"
        icon={<Menu className="size-4" aria-hidden="true" />}
        onClick={onOpenMobileNav}
        className="lg:hidden"
      />
      <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
        <button
          type="button"
          onClick={() => navigate({ name: 'dashboard' })}
          className={cn(
            'shrink-0 rounded-[var(--r-xs)] text-[var(--text-tertiary)] transition-colors hover:text-[var(--text-primary)]',
            'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--focus-ring)]',
          )}
        >
          Studio
        </button>
        <ChevronRight className="size-3.5 shrink-0 text-[var(--text-disabled)]" aria-hidden="true" />
        <span aria-current="page" className="truncate font-medium text-[var(--text-primary)]">
          {title}
        </span>
      </nav>

      <div className="ml-auto flex items-center gap-1">
        <button
          type="button"
          onClick={onOpenPalette}
          className={cn(
            'hidden h-[var(--control-h)] items-center gap-2 rounded-[var(--r-md)] border border-[var(--border-subtle)]',
            'bg-[var(--surface-2)] pr-1.5 pl-2.5 text-xs text-[var(--text-tertiary)] transition-colors sm:flex',
            'hover:border-[var(--border-strong)] hover:text-[var(--text-secondary)]',
          )}
          aria-label="Open command palette"
        >
          <Search className="size-3.5" aria-hidden="true" />
          <span className="pr-6">Search or run a command</span>
          <Kbd>{isMac ? '⌘K' : 'Ctrl K'}</Kbd>
        </button>
        <Tooltip label={theme === 'dark' ? 'Switch to light appearance' : 'Switch to dark appearance'}>
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light appearance' : 'Switch to dark appearance'}
          >
            {theme === 'dark' ? (
              <Sun className="size-4" aria-hidden="true" />
            ) : (
              <Moon className="size-4" aria-hidden="true" />
            )}
          </Button>
        </Tooltip>
        <span
          className="ml-1 hidden size-7 items-center justify-center rounded-full border border-[var(--border-strong)] bg-[var(--surface-3)] text-2xs font-semibold text-[var(--text-secondary)] sm:flex"
          title="Local workspace"
          aria-label="Local workspace"
        >
          L
        </span>
      </div>
    </header>
  );
}
