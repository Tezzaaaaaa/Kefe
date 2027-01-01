import * as React from 'react';
import { useRoute } from '@/app/router';
import { useNewProject } from '@/features/projects/useNewProject';
import { useMediaQuery } from '@/lib/hooks';
import { cn } from '@/lib/cn';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';
import { CommandPalette } from './CommandPalette';

/** Application chrome: navigation, header and the routed workspace region. */
export function AppShell({ children }: { children: React.ReactNode }) {
  const route = useRoute();
  const { create } = useNewProject();
  const [mobileNavOpen, setMobileNavOpen] = React.useState(false);
  const [paletteOpen, setPaletteOpen] = React.useState(false);
  const isDesktop = useMediaQuery('(min-width: 1024px)');

  React.useEffect(() => {
    if (isDesktop) setMobileNavOpen(false);
  }, [isDesktop]);

  React.useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, []);

  const editorRoute = route.name === 'editor';

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[var(--bg-app)]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[100] focus:rounded-[var(--r-sm)] focus:bg-[var(--surface-3)] focus:px-3 focus:py-2 focus:text-sm focus:text-[var(--text-primary)]"
      >
        Skip to content
      </a>
      <Sidebar
        route={route}
        onNavigate={() => setMobileNavOpen(false)}
        onNewProject={() => void create()}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar
          route={route}
          onOpenPalette={() => setPaletteOpen(true)}
          onOpenMobileNav={() => setMobileNavOpen(true)}
        />
        <main
          id="main"
          className={cn(
            'min-h-0 min-w-0 flex-1 overflow-x-clip',
            editorRoute ? 'overflow-hidden' : 'overflow-y-auto',
          )}
        >
          {children}
        </main>
      </div>
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />
    </div>
  );
}
