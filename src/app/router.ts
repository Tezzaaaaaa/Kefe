/**
 * Hash routing.
 *
 * The studio is a single-page application with no server dependency, so hash
 * routes keep deep links working from any static host (including GitHub Pages)
 * without rewrite rules.
 */
import { useSyncExternalStore } from 'react';

export type Route =
  | { name: 'dashboard' }
  | { name: 'projects' }
  | { name: 'editor'; projectId: string }
  | { name: 'footage' }
  | { name: 'effects' }
  | { name: 'song-intro' }
  | { name: 'visualisers' }
  | { name: 'music-players' }
  | { name: 'settings' }
  | { name: 'not-found'; path: string };

export function parseRoute(hash: string): Route {
  const path = hash.replace(/^#/, '').split('?')[0] ?? '';
  const segments = path.split('/').filter(Boolean);
  if (segments.length === 0) return { name: 'dashboard' };
  const [head, second] = segments;
  switch (head) {
    case 'projects':
      return { name: 'projects' };
    case 'editor':
      return second ? { name: 'editor', projectId: decodeURIComponent(second) } : { name: 'projects' };
    case 'library':
      if (second === 'footage') return { name: 'footage' };
      if (second === 'effects') return { name: 'effects' };
      if (second === 'song-intro') return { name: 'song-intro' };
      if (second === 'visualisers') return { name: 'visualisers' };
      if (second === 'music-players') return { name: 'music-players' };
      return { name: 'not-found', path };
    case 'settings':
      return { name: 'settings' };
    default:
      return { name: 'not-found', path };
  }
}

export function routeToPath(route: Route): string {
  switch (route.name) {
    case 'dashboard':
      return '/';
    case 'projects':
      return '/projects';
    case 'editor':
      return `/editor/${encodeURIComponent(route.projectId)}`;
    case 'footage':
      return '/library/footage';
    case 'effects':
      return '/library/effects';
    case 'song-intro':
      return '/library/song-intro';
    case 'visualisers':
      return '/library/visualisers';
    case 'music-players':
      return '/library/music-players';
    case 'settings':
      return '/settings';
    case 'not-found':
      return route.path;
  }
}

export function navigate(route: Route, options: { replace?: boolean } = {}): void {
  const path = `#${routeToPath(route)}`;
  if (window.location.hash === path) return;
  if (options.replace) {
    const url = `${window.location.pathname}${window.location.search}${path}`;
    window.history.replaceState(null, '', url);
  } else {
    window.location.hash = path;
  }
  // `replaceState` does not fire hashchange.
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

function subscribe(callback: () => void): () => void {
  window.addEventListener('hashchange', callback);
  window.addEventListener('popstate', callback);
  return () => {
    window.removeEventListener('hashchange', callback);
    window.removeEventListener('popstate', callback);
  };
}

function getSnapshot(): string {
  return window.location.hash;
}

export function useRoute(): Route {
  const hash = useSyncExternalStore(subscribe, getSnapshot, () => '');
  return parseRoute(hash);
}

export const ROUTE_TITLES: Record<Route['name'], string> = {
  dashboard: 'Studio',
  projects: 'Projects',
  editor: 'Editor',
  footage: 'Footage library',
  effects: 'Lyric treatments',
  'song-intro': 'Song Intro',
  visualisers: 'Visualisers',
  'music-players': 'MiniPlayers',
  settings: 'Settings',
  'not-found': 'Not found',
};
