import * as React from 'react';
import {
  AudioLines,
  Clapperboard,
  Disc3,
  Film,
  FolderKanban,
  LayoutDashboard,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  Type,
  X,
} from 'lucide-react';
import { cn } from '@/lib/cn';
import { IconButton } from '@/design/primitives';
import { navigate, type Route } from '@/app/router';
import { usePersistentState } from '@/lib/hooks';
import { KefeLogo, KefeMark } from './KefeLogo';

interface NavItem {
  route: Route;
  label: string;
  icon: React.ReactNode;
  match: (route: Route) => boolean;
}

interface NavGroup {
  label: string;
  items: NavItem[];
}

const GROUPS: NavGroup[] = [
  {
    label: 'Workspace',
    items: [
      {
        route: { name: 'dashboard' },
        label: 'Studio',
        icon: <LayoutDashboard className="size-4" aria-hidden="true" />,
        match: (route) => route.name === 'dashboard',
      },
      {
        route: { name: 'projects' },
        label: 'Projects',
        icon: <FolderKanban className="size-4" aria-hidden="true" />,
        match: (route) => route.name === 'projects' || route.name === 'editor',
      },
    ],
  },
  {
    label: 'Library',
    items: [
      {
        route: { name: 'footage' },
        label: 'Footage',
        icon: <Film className="size-4" aria-hidden="true" />,
        match: (route) => route.name === 'footage',
      },
      {
        route: { name: 'effects' },
        label: 'Lyric treatments',
        icon: <Type className="size-4" aria-hidden="true" />,
        match: (route) => route.name === 'effects',
      },
      {
        route: { name: 'song-intro' },
        label: 'Song Intro',
        icon: <Clapperboard className="size-4" aria-hidden="true" />,
        match: (route) => route.name === 'song-intro',
      },
      {
        route: { name: 'visualisers' },
        label: 'Visualisers',
        icon: <AudioLines className="size-4" aria-hidden="true" />,
        match: (route) => route.name === 'visualisers',
      },
      {
        route: { name: 'music-players' },
        label: 'MiniPlayers',
        icon: <Disc3 className="size-4" aria-hidden="true" />,
        match: (route) => route.name === 'music-players',
      },
    ],
  },
  {
    label: 'System',
    items: [
      {
        route: { name: 'settings' },
        label: 'Settings',
        icon: <Settings className="size-4" aria-hidden="true" />,
        match: (route) => route.name === 'settings',
      },
    ],
  },
];

interface SidebarProps {
  route: Route;
  onNavigate?: () => void;
  onNewProject: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({ route, onNavigate, onNewProject, mobileOpen, onCloseMobile }: SidebarProps) {
  const [collapsed, setCollapsed] = usePersistentState('kefe-studio:sidebar-collapsed', false);

  const go = (next: Route) => {
    navigate(next);
    onNavigate?.();
    onCloseMobile();
  };

  return (
    <>
      {/* Mobile scrim */}
      <div
        className={cn(
          'fixed inset-0 z-40 bg-[var(--scrim)] transition-opacity lg:hidden',
          mobileOpen ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
        onClick={onCloseMobile}
        aria-hidden="true"
      />
      <aside
        aria-label="Primary navigation"
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex h-dvh w-[var(--sidebar-w)] shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--surface-1)]',
          'transition-[transform,width] duration-[var(--duration-base)] ease-[var(--ease-out)]',
          'lg:static lg:translate-x-0 lg:z-auto',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
          collapsed ? 'lg:w-[var(--sidebar-w-collapsed)]' : 'lg:w-[var(--sidebar-w)]',
        )}
        data-collapsed={collapsed}
      >
        <div className={cn('flex h-[var(--topbar-h)] items-center gap-2 border-b border-[var(--border-subtle)] px-3', collapsed && 'lg:justify-center lg:px-0')}>
          <button
            type="button"
            onClick={() => go({ name: 'dashboard' })}
            className="flex min-w-0 items-center gap-2.5 rounded-[var(--r-sm)] text-left"
            aria-label="Kefe Studio home"
          >
            <KefeLogo className={cn(collapsed && 'lg:hidden')} />
            <span
              className={cn('h-3.5 w-px shrink-0 bg-[var(--border-strong)]', collapsed && 'lg:hidden')}
              aria-hidden="true"
            />
            <span
              className={cn(
                'truncate text-sm font-medium tracking-[-0.01em] text-[var(--text-primary)]',
                collapsed && 'lg:hidden',
              )}
            >
              Studio
            </span>
            <KefeMark className={cn('hidden', collapsed && 'lg:block')} />
          </button>
          <div className={cn('ml-auto flex items-center gap-0.5', collapsed && 'lg:hidden')}>
            <IconButton
              label="Collapse sidebar"
              icon={<PanelLeftClose className="size-4" aria-hidden="true" />}
              size="icon-sm"
              onClick={() => setCollapsed(true)}
              className="hidden lg:inline-flex"
            />
            <IconButton
              label="Close navigation"
              icon={<X className="size-4" aria-hidden="true" />}
              size="icon-sm"
              onClick={onCloseMobile}
              className="lg:hidden"
            />
          </div>
        </div>

        <nav className="min-h-0 flex-1 overflow-y-auto px-2 py-3 scrollbar-none" aria-label="Sections">
          {GROUPS.map((group) => (
            <div key={group.label} className="mb-4 last:mb-0">
              <p className={cn('eyebrow mb-1 px-2', collapsed && 'lg:hidden')}>{group.label}</p>
              <ul className="grid gap-0.5">
                {group.items.map((item) => {
                  const active = item.match(route);
                  return (
                    <li key={item.label}>
                      <button
                        type="button"
                        onClick={() => go(item.route)}
                        aria-current={active ? 'page' : undefined}
                        title={collapsed ? item.label : undefined}
                        className={cn(
                          'group relative flex h-8 w-full items-center gap-2.5 rounded-[var(--r-md)] px-2 text-sm transition-colors duration-[var(--duration-fast)]',
                          active
                            ? 'bg-[var(--surface-3)] font-medium text-[var(--text-primary)]'
                            : 'text-[var(--text-secondary)] hover:bg-[var(--surface-2)] hover:text-[var(--text-primary)]',
                          collapsed && 'lg:justify-center lg:px-0',
                        )}
                      >
                        <span className={cn(active ? 'text-[var(--text-primary)]' : 'text-[var(--text-tertiary)] group-hover:text-[var(--text-secondary)]')}>
                          {item.icon}
                        </span>
                        <span className={cn('truncate', collapsed && 'lg:hidden')}>{item.label}</span>
                        {active ? (
                          <span className={cn('ml-auto size-1.5 rounded-full bg-[var(--brand)]', collapsed && 'lg:hidden')} aria-hidden="true" />
                        ) : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="border-t border-[var(--border-subtle)] p-2">
          {collapsed ? (
            <div className="hidden justify-center lg:flex">
              <IconButton
                label="New project"
                icon={<Plus className="size-4" aria-hidden="true" />}
                variant="primary"
                onClick={onNewProject}
              />
            </div>
          ) : (
            <button
              type="button"
              onClick={() => {
                onNewProject();
                onCloseMobile();
              }}
              className="flex h-[var(--control-h)] w-full items-center justify-center gap-1.5 rounded-[var(--r-md)] bg-[var(--text-primary)] text-sm font-medium text-[var(--text-inverse)] transition-opacity hover:opacity-90"
            >
              <Plus className="size-3.5" aria-hidden="true" />
              New project
            </button>
          )}
          <div className={cn('mt-2 flex items-center gap-2 px-1.5 pb-0.5', collapsed && 'lg:justify-center lg:px-0')}>
            <span className="size-1.5 shrink-0 rounded-full bg-[var(--success)]" aria-hidden="true" />
            <p className={cn('truncate text-2xs text-[var(--text-tertiary)]', collapsed && 'lg:hidden')}>
              Local workspace · saved in this browser
            </p>
          </div>
          <div className={cn('hidden', collapsed && 'lg:flex lg:justify-center')}>
            <IconButton
              label="Expand sidebar"
              icon={<PanelLeftOpen className="size-4" aria-hidden="true" />}
              size="icon-sm"
              onClick={() => setCollapsed(false)}
            />
          </div>
        </div>
      </aside>
    </>
  );
}
