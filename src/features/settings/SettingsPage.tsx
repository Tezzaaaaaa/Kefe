import * as React from 'react';
import { Database, HardDrive, Info, Keyboard, Moon, Sun, Trash2 } from 'lucide-react';
import {
  Badge,
  Button,
  Card,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Divider,
  Field,
  Kbd,
  SectionLabel,
  Select,
  Switch,
  useToast,
} from '@/design/primitives';
import { usePreferences } from '@/app/preferences';
import { useProjectRepository } from '@/app/services';
import { formatBytes, pluralize } from '@/lib/format';
import { cn } from '@/lib/cn';

const SHORTCUTS: { keys: string[]; action: string; context: string }[] = [
  { keys: ['Space'], action: 'Play or pause', context: 'Editor' },
  { keys: ['←', '→'], action: 'Seek 1 second', context: 'Editor' },
  { keys: ['Shift', '←/→'], action: 'Seek 5 seconds', context: 'Editor' },
  { keys: ['Home'], action: 'Return to start', context: 'Editor' },
  { keys: ['⌘', 'S'], action: 'Save now', context: 'Editor' },
  { keys: ['⌘', 'K'], action: 'Command palette', context: 'Global' },
  { keys: ['Esc'], action: 'Close dialog or menu', context: 'Global' },
];

export function SettingsPage() {
  const { theme, setTheme, reduceMotion, setReduceMotion, systemPrefersReducedMotion, autoLyrics, setAutoLyrics,
    defaultAspect, setDefaultAspect, defaultResolution, setDefaultResolution, defaultFps, setDefaultFps,
    defaultBitrate, setDefaultBitrate, defaultIncludeAudio, setDefaultIncludeAudio } = usePreferences();
  const repository = useProjectRepository();
  const { toast } = useToast();
  const [usage, setUsage] = React.useState<{ used: number; quota: number } | null>(null);
  const [persisted, setPersisted] = React.useState<boolean | null>(null);
  const [projectCount, setProjectCount] = React.useState<number | null>(null);
  const [confirmClear, setConfirmClear] = React.useState(false);
  const [clearing, setClearing] = React.useState(false);

  const refreshStorage = React.useCallback(async () => {
    try {
      const estimate = await navigator.storage?.estimate?.();
      if (estimate) setUsage({ used: estimate.usage ?? 0, quota: estimate.quota ?? 0 });
      if (navigator.storage?.persisted) setPersisted(await navigator.storage.persisted());
    } catch {
      setUsage(null);
    }
  }, []);

  React.useEffect(() => {
    void refreshStorage();
    void repository
      .list()
      .then((projects) => setProjectCount(projects.length))
      .catch(() => setProjectCount(null));
  }, [refreshStorage, repository]);

  const requestPersistence = async () => {
    try {
      if (!navigator.storage?.persist) {
        toast({ title: 'Not available', description: 'This browser does not offer persistent storage requests.', tone: 'warning' });
        return;
      }
      const granted = await navigator.storage.persist();
      setPersisted(granted);
      toast({
        title: granted ? 'Persistent storage granted' : 'Persistent storage not granted',
        description: granted
          ? 'The browser should keep your projects until you clear site data.'
          : 'The browser may evict storage under pressure. Export backups for important work.',
        tone: granted ? 'success' : 'warning',
      });
    } catch (error) {
      toast({
        title: 'Request failed',
        description: error instanceof Error ? error.message : undefined,
        tone: 'danger',
      });
    }
  };

  const clearAllData = async () => {
    setClearing(true);
    try {
      const projects = await repository.list();
      for (const project of projects) {
        await repository.delete(project.id);
      }
      const remainingAssets = await repository.listAssets();
      for (const asset of remainingAssets) {
        await repository.deleteAsset(asset.id);
      }
      for (const key of Object.keys(localStorage)) {
        if (key.startsWith('kefe-studio:')) localStorage.removeItem(key);
      }
      toast({ title: 'Local data cleared', description: 'Reloading the studio.', tone: 'success' });
      setTimeout(() => window.location.reload(), 500);
    } catch (error) {
      toast({
        title: 'Could not clear local data',
        description: error instanceof Error ? error.message : undefined,
        tone: 'danger',
        duration: 0,
      });
    } finally {
      setClearing(false);
      setConfirmClear(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 lg:px-8 lg:py-9">
      <header className="border-b border-[var(--border-subtle)] pb-5">
        <p className="eyebrow">System</p>
        <h1 className="mt-1.5 text-2xl font-semibold tracking-[-0.02em] text-[var(--text-primary)]">Settings</h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Appearance, local storage and keyboard reference for this browser.
        </p>
      </header>

      <div className="mt-6 grid gap-6">
        <Card className="p-4">
          <SectionLabel as="h2">Appearance</SectionLabel>
          <div className="mt-3 grid gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium text-[var(--text-primary)]">Theme</p>
                <p className="mt-0.5 text-2xs text-[var(--text-tertiary)]">Applies immediately and is remembered.</p>
              </div>
              <div role="group" aria-label="Theme" className="flex items-center gap-1 rounded-[var(--r-md)] border border-[var(--border-subtle)] bg-[var(--surface-2)] p-0.5">
                {[
                  { value: 'dark' as const, label: 'Dark', icon: <Moon className="size-3.5" aria-hidden="true" /> },
                  { value: 'light' as const, label: 'Light', icon: <Sun className="size-3.5" aria-hidden="true" /> },
                ].map((option) => (
                  <button
                    key={option.value}
                    type="button"
                    aria-pressed={theme === option.value}
                    onClick={() => setTheme(option.value)}
                    className={cn(
                      'flex h-[26px] items-center gap-1.5 rounded-[var(--r-sm)] px-2 text-xs transition-colors',
                      theme === option.value
                        ? 'bg-[var(--surface-active)] text-[var(--text-primary)]'
                        : 'text-[var(--text-tertiary)] hover:text-[var(--text-primary)]',
                    )}
                  >
                    {option.icon}
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
            <Divider />
            <Switch
              label="Reduce interface motion"
              description={
                systemPrefersReducedMotion
                  ? 'Your system already requests reduced motion; it is honoured regardless of this setting.'
                  : 'Shortens transitions and pauses decorative movement in the interface.'
              }
              checked={reduceMotion}
              onCheckedChange={setReduceMotion}
            />
            <Switch
              label="Look up synced lyrics on import"
              description="Sends only the track title and artist (from ID3 tags or the filename) to lrclib.net. Audio and video never leave the browser. This is a metadata match, not transcription."
              checked={autoLyrics}
              onCheckedChange={setAutoLyrics}
            />
          </div>
        </Card>

        <Card className="p-4">
          <SectionLabel as="h2">New project defaults</SectionLabel>
          <p className="mt-1 text-2xs leading-relaxed text-[var(--text-tertiary)]">
            Applied to new compositions only. Existing projects keep their own aspect ratio and export settings.
          </p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <Field label="Canvas aspect ratio">
              <Select aria-label="Default aspect ratio" value={defaultAspect} onValueChange={(value) => setDefaultAspect(value as '16:9' | '9:16' | '1:1')}
                options={[{ value: '16:9', label: 'Landscape · 16:9' }, { value: '9:16', label: 'Portrait · 9:16' }, { value: '1:1', label: 'Square · 1:1' }]} />
            </Field>
            <Field label="Export resolution">
              <Select aria-label="Default export resolution" value={String(defaultResolution)} onValueChange={(value) => setDefaultResolution(Number(value) === 720 ? 720 : 1080)}
                options={[{ value: '720', label: '720p · lighter files' }, { value: '1080', label: '1080p · higher detail' }]} />
            </Field>
            <Field label="Frame rate">
              <Select aria-label="Default frame rate" value={String(defaultFps)} onValueChange={(value) => setDefaultFps(Number(value) === 60 ? 60 : 30)}
                options={[{ value: '30', label: '30 fps · standard' }, { value: '60', label: '60 fps · smoother motion' }]} />
            </Field>
            <Field label="Video bitrate">
              <Select aria-label="Default video bitrate" value={String(defaultBitrate)} onValueChange={(value) => setDefaultBitrate(Number(value))}
                options={[{ value: '4', label: '4 Mbps · compact' }, { value: '8', label: '8 Mbps · balanced' }, { value: '12', label: '12 Mbps · high quality' }, { value: '16', label: '16 Mbps · very high quality' }]} />
            </Field>
          </div>
          <Divider />
          <Switch label="Include source audio in exports" description="Enabled by default for new projects that use an audio track." checked={defaultIncludeAudio} onCheckedChange={setDefaultIncludeAudio} />
        </Card>

        <Card className="p-4">
          <SectionLabel as="h2" aside={<Badge tone="outline">Local only</Badge>}>Storage</SectionLabel>
          <div className="mt-3 grid gap-3">
            <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              <div className="rounded-[var(--r-sm)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-2">
                <dt className="flex items-center gap-1 text-2xs text-[var(--text-tertiary)]">
                  <Database className="size-3" aria-hidden="true" /> Projects
                </dt>
                <dd className="numeric mt-0.5 text-sm text-[var(--text-primary)]">
                  {projectCount === null ? '—' : projectCount}
                </dd>
              </div>
              <div className="rounded-[var(--r-sm)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-2">
                <dt className="flex items-center gap-1 text-2xs text-[var(--text-tertiary)]">
                  <HardDrive className="size-3" aria-hidden="true" /> Used
                </dt>
                <dd className="numeric mt-0.5 text-sm text-[var(--text-primary)]">
                  {usage ? formatBytes(usage.used) : '—'}
                </dd>
              </div>
              <div className="rounded-[var(--r-sm)] border border-[var(--border-subtle)] bg-[var(--surface-2)] px-2.5 py-2">
                <dt className="text-2xs text-[var(--text-tertiary)]">Quota</dt>
                <dd className="numeric mt-0.5 text-sm text-[var(--text-primary)]">
                  {usage ? formatBytes(usage.quota) : '—'}
                </dd>
              </div>
            </dl>
            <p className="text-2xs leading-relaxed text-[var(--text-tertiary)]">
              Projects and media live in this browser's IndexedDB. Persistent storage:{' '}
              <span className="text-[var(--text-secondary)]">
                {persisted === null ? 'unknown' : persisted ? 'granted' : 'not granted'}
              </span>
              .
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" size="sm" onClick={() => void requestPersistence()}>
                Request persistent storage
              </Button>
              <Button variant="secondary" size="sm" onClick={() => void refreshStorage()}>
                Refresh usage
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setConfirmClear(true)}>
                <Trash2 className="size-3.5" aria-hidden="true" />
                Clear all local data
              </Button>
            </div>
          </div>
        </Card>

        <Card className="p-4">
          <SectionLabel
            as="h2"
            aside={<Keyboard className="size-3.5 text-[var(--text-tertiary)]" aria-hidden="true" />}
          >
            Keyboard
          </SectionLabel>
          <ul className="mt-3 grid gap-1.5">
            {SHORTCUTS.map((shortcut) => (
              <li key={shortcut.action} className="flex items-center justify-between gap-3 text-xs">
                <span className="text-[var(--text-secondary)]">
                  {shortcut.action}
                  <span className="ml-1.5 text-2xs text-[var(--text-tertiary)]">{shortcut.context}</span>
                </span>
                <span className="flex items-center gap-1">
                  {shortcut.keys.map((key) => (
                    <Kbd key={key}>{key}</Kbd>
                  ))}
                </span>
              </li>
            ))}
          </ul>
        </Card>

        <Card className="p-4">
          <SectionLabel as="h2">About this build</SectionLabel>
          <div className="mt-3 grid gap-2 text-2xs leading-relaxed text-[var(--text-tertiary)]">
            <p>
              Kefe Studio 0.1.0 · an independent, local-first lyric-video workspace. Project schema v2 with
              automatic forward migrations.
            </p>
            <p>
              Media decoding uses Web Audio; recording uses Canvas capture plus MediaRecorder. Type families are
              requested from Google Fonts, so first load needs a network connection; local fallback stacks keep
              text legible offline.
            </p>
            <p className="flex items-start gap-1.5">
              <Info className="mt-px size-3 shrink-0" aria-hidden="true" />
              Synced lyrics can be matched by track metadata through LRCLIB when they are available. Not included:
              cloud sync, accounts, audio transcription, word-level timing and server-side rendering. These are
              documented as future extension points rather than presented as features.
            </p>
          </div>
        </Card>
      </div>

      <Dialog open={confirmClear} onOpenChange={setConfirmClear}>
        <DialogContent size="sm">
          <DialogHeader>
            <DialogTitle>Clear all local data?</DialogTitle>
            <DialogDescription>
              This permanently deletes {projectCount === null ? 'your projects' : pluralize(projectCount, 'project')}{' '}
              and every imported media file from this browser, plus saved presets and preferences. Exported clips
              are untouched.
            </DialogDescription>
          </DialogHeader>
          <DialogBody>
            <p className="text-2xs leading-relaxed text-[var(--text-tertiary)]">
              Export a backup from the Projects page first if you want to keep the composition text and styling.
            </p>
          </DialogBody>
          <DialogFooter>
            <Button variant="ghost" onClick={() => setConfirmClear(false)}>
              Cancel
            </Button>
            <Button variant="danger" loading={clearing} loadingLabel="Clearing…" onClick={() => void clearAllData()}>
              Delete everything
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
