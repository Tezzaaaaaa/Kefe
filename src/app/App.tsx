import * as React from 'react';
import { ServicesProvider } from './services';
import { PreferencesProvider } from './preferences';
import { TooltipProvider, ToastProvider } from '@/design/primitives';
import { ErrorBoundary } from './ErrorBoundary';
import { AppShell } from './shell/AppShell';
import { ROUTE_TITLES, useRoute, type Route } from './router';
import { DashboardPage } from '@/features/projects/DashboardPage';
import { Button, EmptyState, Spinner } from '@/design/primitives';

/**
 * Routes other than the dashboard are split out of the entry chunk. The editor
 * carries the preview engine and export pipeline, which most visits to the
 * studio never need.
 */
const ProjectsPage = React.lazy(() =>
  import('@/features/projects/ProjectsPage').then((module) => ({ default: module.ProjectsPage })),
);
const FootageLibraryPage = React.lazy(() =>
  import('@/features/libraries/FootageLibraryPage').then((module) => ({ default: module.FootageLibraryPage })),
);
const EffectsLibraryPage = React.lazy(() =>
  import('@/features/libraries/EffectsLibraryPage').then((module) => ({ default: module.EffectsLibraryPage })),
);
const VisualisersLibraryPage = React.lazy(() =>
  import('@/features/libraries/VisualisersLibraryPage').then((module) => ({
    default: module.VisualisersLibraryPage,
  })),
);
const SongIntroLibraryPage = React.lazy(() =>
  import('@/features/libraries/SongIntroLibraryPage').then((module) => ({
    default: module.SongIntroLibraryPage,
  })),
);
const KefeMusicPlayersLibraryPage = React.lazy(() =>
  import('@/features/libraries/KefeMusicPlayersLibraryPage').then((module) => ({
    default: module.KefeMusicPlayersLibraryPage,
  })),
);
const SettingsPage = React.lazy(() =>
  import('@/features/settings/SettingsPage').then((module) => ({ default: module.SettingsPage })),
);
const EditorPage = React.lazy(() =>
  import('@/features/editor/EditorPage').then((module) => ({ default: module.EditorPage })),
);

function RouteFallback() {
  return (
    <div className="flex min-h-[60vh] items-center justify-center gap-2 text-sm text-[var(--text-tertiary)]">
      <Spinner className="size-4" />
      Loading workspace…
    </div>
  );
}

function RouteView({ route }: { route: Route }) {
  switch (route.name) {
    case 'dashboard':
      return <DashboardPage />;
    case 'projects':
      return <ProjectsPage />;
    case 'editor':
      return <EditorPage projectId={route.projectId} />;
    case 'footage':
      return <FootageLibraryPage />;
    case 'effects':
      return <EffectsLibraryPage />;
    case 'visualisers':
      return <VisualisersLibraryPage />;
    case 'song-intro':
      return <SongIntroLibraryPage />;
    case 'music-players':
      return <KefeMusicPlayersLibraryPage />;
    case 'settings':
      return <SettingsPage />;
    case 'not-found':
      return (
        <div className="mx-auto flex min-h-[60vh] w-full max-w-md items-center px-6">
          <EmptyState
            className="w-full"
            title="Page not found"
            description={`There is no route for “${route.path || '/'}”.`}
            action={
              <Button variant="primary" onClick={() => { window.location.hash = '#/'; }}>
                Back to Studio
              </Button>
            }
          />
        </div>
      );
  }
}

function RoutedApp() {
  const route = useRoute();
  React.useEffect(() => {
    const title = ROUTE_TITLES[route.name];
    if (route.name !== 'editor') document.title = `${title} — Kefe Studio`;
  }, [route.name]);

  return (
    <AppShell>
      <React.Suspense fallback={<RouteFallback />}>
        <RouteView route={route} />
      </React.Suspense>
    </AppShell>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <PreferencesProvider>
        <ServicesProvider>
          <ToastProvider>
            <TooltipProvider delayDuration={450} skipDelayDuration={200}>
              <RoutedApp />
            </TooltipProvider>
          </ToastProvider>
        </ServicesProvider>
      </PreferencesProvider>
    </ErrorBoundary>
  );
}
