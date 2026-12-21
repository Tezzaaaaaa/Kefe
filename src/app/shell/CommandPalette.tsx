import * as React from 'react';
import {
  AudioLines,
  Film,
  FolderKanban,
  LayoutDashboard,
  Moon,
  Plus,
  Search,
  Settings,
  Sun,
  Type,
} from 'lucide-react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import { usePreferences } from '@/app/preferences';
import { navigate, type Route } from '@/app/router';
import { useNewProject } from '@/features/projects/useNewProject';
import { cn } from '@/lib/cn';
import { Kbd } from '@/design/primitives';

interface Command {
  id: string;
  label: string;
  group: string;
  keywords: string;
  icon: React.ReactNode;
  shortcut?: string;
  run: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** ⌘K command palette: navigation and the actions that make sense globally. */
export function CommandPalette({ open, onOpenChange }: CommandPaletteProps) {
  const { theme, setTheme } = usePreferences();
  const { create } = useNewProject();
  const [query, setQuery] = React.useState('');
  const [activeIndex, setActiveIndex] = React.useState(0);
  const inputRef = React.useRef<HTMLInputElement>(null);

  const close = React.useCallback(() => {
    onOpenChange(false);
    setQuery('');
    setActiveIndex(0);
  }, [onOpenChange]);

  const commands = React.useMemo<Command[]>(() => {
    const go = (route: Route) => () => {
      navigate(route);
      close();
    };
    return [
      {
        id: 'new-project',
        label: 'New project',
        group: 'Actions',
        keywords: 'create start blank',
        icon: <Plus className="size-3.5" aria-hidden="true" />,
        run: () => {
          close();
          void create();
        },
      },
      {
        id: 'theme',
        label: theme === 'dark' ? 'Switch to light appearance' : 'Switch to dark appearance',
        group: 'Actions',
        keywords: 'theme dark light appearance',
        icon:
          theme === 'dark' ? (
            <Sun className="size-3.5" aria-hidden="true" />
          ) : (
            <Moon className="size-3.5" aria-hidden="true" />
          ),
        run: () => {
          setTheme(theme === 'dark' ? 'light' : 'dark');
          close();
        },
      },
      {
        id: 'studio',
        label: 'Go to Studio',
        group: 'Navigate',
        keywords: 'home dashboard overview',
        icon: <LayoutDashboard className="size-3.5" aria-hidden="true" />,
        run: go({ name: 'dashboard' }),
      },
      {
        id: 'projects',
        label: 'Go to Projects',
        group: 'Navigate',
        keywords: 'all work files',
        icon: <FolderKanban className="size-3.5" aria-hidden="true" />,
        run: go({ name: 'projects' }),
      },
      {
        id: 'footage',
        label: 'Go to Footage library',
        group: 'Navigate',
        keywords: 'stock video ambient backgrounds media',
        icon: <Film className="size-3.5" aria-hidden="true" />,
        run: go({ name: 'footage' }),
      },
      {
        id: 'effects',
        label: 'Go to Lyric treatments',
        group: 'Navigate',
        keywords: 'effects typography styles',
        icon: <Type className="size-3.5" aria-hidden="true" />,
        run: go({ name: 'effects' }),
      },
      {
        id: 'visualisers',
        label: 'Go to Visualisers',
        group: 'Navigate',
        keywords: 'audio reactive spectrum visualiser',
        icon: <AudioLines className="size-3.5" aria-hidden="true" />,
        run: go({ name: 'visualisers' }),
      },
      {
        id: 'settings',
        label: 'Go to Settings',
        group: 'Navigate',
        keywords: 'preferences storage appearance',
        icon: <Settings className="size-3.5" aria-hidden="true" />,
        run: go({ name: 'settings' }),
      },
    ];
  }, [close, create, setTheme, theme]);

  const filtered = React.useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return commands;
    return commands.filter((command) =>
      `${command.label} ${command.keywords} ${command.group}`.toLowerCase().includes(needle),
    );
  }, [commands, query]);

  React.useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  React.useEffect(() => {
    if (open) {
      const timer = setTimeout(() => inputRef.current?.focus(), 10);
      return () => clearTimeout(timer);
    }
    return undefined;
  }, [open]);

  const handleKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      setActiveIndex((index) => (filtered.length === 0 ? 0 : (index + 1) % filtered.length));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setActiveIndex((index) => (filtered.length === 0 ? 0 : (index - 1 + filtered.length) % filtered.length));
    } else if (event.key === 'Enter') {
      event.preventDefault();
      const command = filtered[activeIndex];
      if (command) command.run();
    }
  };

  const groups = React.useMemo(() => {
    const map = new Map<string, Command[]>();
    filtered.forEach((command) => {
      const list = map.get(command.group) ?? [];
      list.push(command);
      map.set(command.group, list);
    });
    return [...map.entries()];
  }, [filtered]);

  let runningIndex = -1;

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-[70] bg-[var(--scrim)] data-[state=open]:animate-fade-in" />
        <DialogPrimitive.Content
          aria-label="Command palette"
          className="fixed top-[12vh] left-1/2 z-[70] w-[calc(100vw-2rem)] max-w-lg -translate-x-1/2 overflow-hidden rounded-[var(--r-lg)] border border-[var(--border-strong)] bg-[var(--surface-1)] shadow-lg data-[state=open]:animate-slide-up"
          onKeyDown={handleKeyDown}
        >
          <DialogPrimitive.Title className="sr-only">Command palette</DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            Search for a page or action, then press Enter to run it.
          </DialogPrimitive.Description>
          <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] px-3">
            <Search className="size-4 shrink-0 text-[var(--text-tertiary)]" aria-hidden="true" />
            <input
              ref={inputRef}
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search pages and actions…"
              aria-label="Search commands"
              className="h-11 w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] focus:outline-none"
              autoComplete="off"
              spellCheck={false}
            />
            <Kbd>esc</Kbd>
          </div>
          <div className="max-h-[50vh] overflow-y-auto p-1.5">
            {filtered.length === 0 ? (
              <p className="px-3 py-6 text-center text-sm text-[var(--text-tertiary)]">
                No commands match “{query}”.
              </p>
            ) : (
              groups.map(([group, items]) => (
                <div key={group} className="mb-1 last:mb-0">
                  <p className="eyebrow px-2 py-1.5">{group}</p>
                  <ul role="listbox" aria-label={group}>
                    {items.map((command) => {
                      runningIndex += 1;
                      const index = runningIndex;
                      return (
                        <li key={command.id}>
                          <button
                            type="button"
                            role="option"
                            aria-selected={index === activeIndex}
                            onMouseEnter={() => setActiveIndex(index)}
                            onClick={command.run}
                            className={cn(
                              'flex w-full items-center gap-2.5 rounded-[var(--r-sm)] px-2 py-2 text-left text-sm',
                              index === activeIndex
                                ? 'bg-[var(--surface-3)] text-[var(--text-primary)]'
                                : 'text-[var(--text-secondary)]',
                            )}
                          >
                            <span className="text-[var(--text-tertiary)]">{command.icon}</span>
                            <span className="flex-1 truncate">{command.label}</span>
                            {command.shortcut ? <Kbd>{command.shortcut}</Kbd> : null}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))
            )}
          </div>
          <div className="flex items-center gap-3 border-t border-[var(--border-subtle)] px-3 py-2 text-2xs text-[var(--text-tertiary)]">
            <span className="flex items-center gap-1">
              <Kbd>↑</Kbd>
              <Kbd>↓</Kbd> to move
            </span>
            <span className="flex items-center gap-1">
              <Kbd>↵</Kbd> to run
            </span>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
