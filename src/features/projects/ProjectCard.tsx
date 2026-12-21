import { Copy, Download, FolderOpen, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import {
  Badge,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  IconButton,
} from '@/design/primitives';
import { formatClock, formatRelativeTime, pluralize } from '@/lib/format';
import { firstLyricLine, projectDurationSeconds, type ProjectDocument } from '@/domain/project';
import { getFont, nearestWeight } from '@/features/typography/fonts';
import { getBackground } from '@/engine/registries';
import { ensureRenderersRegistered } from '@/features/registry';
import { cn } from '@/lib/cn';

interface ProjectCardProps {
  project: ProjectDocument;
  effectName: string;
  onOpen: () => void;
  onRename: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  onExportBackup: () => void;
}

/**
 * Project card with an honest type specimen: it renders the project's real
 * first lyric line using its saved typography, not a fabricated thumbnail.
 */
export function ProjectCard({
  project,
  effectName,
  onOpen,
  onRename,
  onDuplicate,
  onDelete,
  onExportBackup,
}: ProjectCardProps) {
  ensureRenderersRegistered();
  const lyric = firstLyricLine(project);
  const duration = projectDurationSeconds(project);
  const font = getFont(project.typography.familyId);
  const background = getBackground(project.background.id);
  const baseTint =
    typeof project.background.config['baseColor'] === 'string'
      ? (project.background.config['baseColor'] as string)
      : 'var(--bg-stage)';
  const accentTint =
    typeof project.background.config['accentColor'] === 'string'
      ? (project.background.config['accentColor'] as string)
      : baseTint;

  const specimenText = lyric
    ? project.typography.casing === 'upper'
      ? lyric.toUpperCase()
      : lyric
    : 'No lyrics yet';

  return (
    <article
      className={cn(
        'group relative flex min-w-0 flex-col overflow-hidden rounded-[var(--r-lg)] border border-[var(--border-subtle)]',
        'bg-[var(--surface-1)] transition-colors duration-[var(--duration-fast)] hover:border-[var(--border-strong)]',
      )}
    >
      <button
        type="button"
        onClick={onOpen}
        className="relative block w-full text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[var(--focus-ring)]"
        aria-label={`Open ${project.name}`}
      >
        <div
          className="relative flex aspect-[16/9] items-center justify-center overflow-hidden px-5"
          style={{
            background: `radial-gradient(circle at 30% 20%, ${accentTint}, ${baseTint} 65%)`,
          }}
        >
          <div
            className="w-full overflow-hidden text-center"
            style={{
              color: project.typography.color,
              fontFamily: font.stack,
              fontWeight: nearestWeight(project.typography.familyId, project.typography.weight),
              letterSpacing: `${project.typography.tracking}em`,
              lineHeight: project.typography.lineHeight,
              textAlign: project.typography.align,
              fontSize: 'clamp(0.875rem, 2.1vw, 1.5rem)',
              opacity: lyric ? 1 : 0.4,
              textShadow: '0 1px 12px rgba(0,0,0,0.35)',
            }}
          >
            <span className="line-clamp-2 px-1">{specimenText}</span>
          </div>
          <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/25 to-transparent" aria-hidden="true" />
          <span className="absolute top-2 left-2 flex items-center gap-1">
            <Badge tone="neutral" className="border-black/10 bg-black/35 text-white/80 backdrop-blur-[2px]">
              {project.aspect}
            </Badge>
          </span>
          <span className="absolute top-2 right-2">
            <Badge tone="neutral" className="border-black/10 bg-black/35 text-white/80 backdrop-blur-[2px]">
              {effectName}
            </Badge>
          </span>
        </div>
      </button>

      <div className="flex items-start gap-2 border-t border-[var(--border-subtle)] px-3 py-2.5">
        <div className="min-w-0 flex-1">
          <button
            type="button"
            onClick={onOpen}
            className="block max-w-full truncate rounded-[var(--r-xs)] text-sm font-medium text-[var(--text-primary)] hover:underline hover:decoration-[var(--border-strong)] hover:underline-offset-2"
          >
            {project.name}
          </button>
          <p className="mt-0.5 truncate text-2xs text-[var(--text-tertiary)]">
            {project.media
              ? `${project.media.kind === 'audio' ? 'Audio' : 'Video'} · ${formatClock(duration)} · ${pluralize(project.lyrics.lines.length, 'line')}`
              : `No media · ${pluralize(project.lyrics.lines.length, 'line')}`}
            {' · '}
            {background?.name ?? 'Background'}
            {' · '}
            {formatRelativeTime(project.updatedAt)}
          </p>
        </div>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <IconButton
              label={`Actions for ${project.name}`}
              icon={<MoreHorizontal className="size-4" aria-hidden="true" />}
              size="icon-sm"
            />
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" aria-label={`Actions for ${project.name}`}>
            <DropdownMenuItem icon={<FolderOpen className="size-3.5" aria-hidden="true" />} onSelect={onOpen}>
              Open
            </DropdownMenuItem>
            <DropdownMenuItem icon={<Pencil className="size-3.5" aria-hidden="true" />} onSelect={onRename}>
              Rename…
            </DropdownMenuItem>
            <DropdownMenuItem icon={<Copy className="size-3.5" aria-hidden="true" />} onSelect={onDuplicate}>
              Duplicate
            </DropdownMenuItem>
            <DropdownMenuItem icon={<Download className="size-3.5" aria-hidden="true" />} onSelect={onExportBackup}>
              Export backup
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              destructive
              icon={<Trash2 className="size-3.5" aria-hidden="true" />}
              onSelect={onDelete}
            >
              Delete…
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </article>
  );
}
