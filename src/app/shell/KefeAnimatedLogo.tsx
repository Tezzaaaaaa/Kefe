import * as React from 'react';
import { usePreferences, useMotionReduced } from '@/app/preferences';
import { cn } from '@/lib/cn';

const BRAND = './brand';

/**
 * The animated KEFE wordmark used on the home page.
 *
 * The supplied GIFs are served as animated WebP (transparent, smaller) with the
 * GIF as a `<picture>` fallback. The static vector wordmark is used when motion
 * is reduced or when both animation files fail, so the brand never disappears.
 */
export function KefeAnimatedLogo({ className }: { className?: string }) {
  const reduceMotion = useMotionReduced();
  const { theme } = usePreferences();
  const [failed, setFailed] = React.useState(false);
  const dark = theme === 'dark';
  const still = dark ? `${BRAND}/logo-light.svg` : `${BRAND}/logo.svg`;

  if (reduceMotion || failed) {
    return (
      <span className={cn('inline-flex items-center', className)} role="img" aria-label="KEFE">
        <img
          src={still}
          alt=""
          aria-hidden="true"
          draggable={false}
          className="h-full w-auto select-none"
        />
      </span>
    );
  }

  const base = `${BRAND}/kefe-animated-${dark ? 'dark' : 'light'}`;
  return (
    <span className={cn('inline-flex items-center', className)} role="img" aria-label="KEFE">
      <picture className="block h-full">
        <source srcSet={`${base}.webp`} type="image/webp" />
        <img
          src={`${base}.gif`}
          width={560}
          height={146}
          alt=""
          aria-hidden="true"
          draggable={false}
          className="block h-full w-auto select-none"
          onError={() => setFailed(true)}
        />
      </picture>
    </span>
  );
}
