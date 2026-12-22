/**
 * Shared `<video>` elements for the bundled motion-loop backgrounds.
 *
 * One element per loop slug, created on demand, kept muted and looping, and
 * attached off-screen so autoplay policies allow playback. Only the active
 * slug plays; switching clips pauses the previous element so decoding stays
 * bounded. Elements are never removed — the catalogue is ten clips — and the
 * helper is a no-op without a DOM, so tests draw the honest loading state.
 */
import { loopMediaUrl } from './footageCatalog';

const videos = new Map<string, HTMLVideoElement>();
const playPending = new WeakSet<HTMLVideoElement>();
let activeSlug: string | null = null;

function attach(video: HTMLVideoElement): void {
  if (typeof document === 'undefined' || !document.body) return;
  video.setAttribute('aria-hidden', 'true');
  video.style.cssText =
    'position:fixed;left:-9999px;top:0;width:1px;height:1px;opacity:0;pointer-events:none';
  document.body.appendChild(video);
}

/** The shared player for a bundled loop slug, created on first use. */
export function getLoopVideo(slug: string): HTMLVideoElement | null {
  if (typeof document === 'undefined' || !slug) return null;
  let video = videos.get(slug);
  if (!video) {
    video = document.createElement('video');
    video.src = loopMediaUrl(slug, 'master');
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.preload = 'auto';
    attach(video);
    videos.set(slug, video);
  }
  if (activeSlug && activeSlug !== slug) {
    videos.get(activeSlug)?.pause();
  }
  activeSlug = slug;
  return video;
}

/** Start playback once, without spamming `play()` while a call is in flight. */
export function requestLoopPlay(video: HTMLVideoElement): void {
  if (!video.paused || playPending.has(video)) return;
  playPending.add(video);
  try {
    const attempt = video.play() as Promise<void> | undefined;
    if (attempt && typeof attempt.catch === 'function') {
      void attempt.catch(() => undefined).finally(() => playPending.delete(video));
    } else {
      playPending.delete(video);
    }
  } catch {
    playPending.delete(video);
  }
}

/** Reduced motion keeps the loop parked on its first frame. */
export function parkLoop(video: HTMLVideoElement): void {
  try {
    video.pause();
    if (video.currentTime > 0.02) video.currentTime = 0;
  } catch {
    /* Some hosts forbid seeking; staying paused is still the dampened state. */
  }
}
