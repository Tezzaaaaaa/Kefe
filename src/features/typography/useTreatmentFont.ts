import * as React from 'react';
import { loadTreatmentFont, primaryTreatmentFaceId } from './treatmentFonts';

/**
 * Wait for a lyric treatment's display font before its preview paints.
 *
 * `active` is the IntersectionObserver-driven "is this card on screen" flag from
 * `RendererThumb`, so scrolling the library only fetches the faces the visitor
 * actually reaches. The hook never blocks the UI: if the font is slow or
 * unavailable the thumbnail still draws with its metric-matched fallback.
 */
export function useTreatmentFont(effectId: string | undefined, active: boolean): boolean {
  const faceId = effectId ? primaryTreatmentFaceId(effectId) : null;
  const [readyFor, setReadyFor] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!active || !effectId || !faceId) return;
    let alive = true;
    void loadTreatmentFont(effectId).then(() => {
      if (alive) setReadyFor(effectId);
    });
    return () => {
      alive = false;
    };
  }, [active, effectId, faceId]);

  if (!faceId) return true;
  return readyFor === effectId;
}
