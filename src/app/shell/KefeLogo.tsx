import { cn } from '@/lib/cn';

/**
 * Official KEFE brand artwork.
 *
 * The files in `public/brand/` are byte-for-byte copies of the product
 * repository's `apps/web/app/brand/` assets — the wordmark, the app icon and
 * the PWA icons are not redrawn or recoloured here. See `docs/BRAND.md` for the
 * provenance table and the one upstream file that is deliberately not shipped.
 *
 * Both wordmark colourways are rendered and swapped by CSS (`data-theme`), so
 * the logo is correct before React has mounted and needs no theme context.
 */
export function KefeLogo({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex min-w-0 items-center', className)} aria-hidden="true">
      <img
        src="./brand/logo.svg"
        alt=""
        width={1162}
        height={440}
        draggable={false}
        className="kefe-logo-on-light h-[22px] w-auto select-none"
      />
      <img
        src="./brand/logo-light.svg"
        alt=""
        width={1162}
        height={440}
        draggable={false}
        className="kefe-logo-on-dark h-[22px] w-auto select-none"
      />
    </span>
  );
}

/** Square app mark used when the sidebar is collapsed. */
export function KefeMark({ className }: { className?: string }) {
  return (
    <img
      src="./brand/favicon.svg"
      alt=""
      width={28}
      height={28}
      draggable={false}
      aria-hidden="true"
      className={cn('size-7 shrink-0 rounded-[var(--r-sm)] select-none', className)}
    />
  );
}
