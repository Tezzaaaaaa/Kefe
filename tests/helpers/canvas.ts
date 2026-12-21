/** Mock 2D context + media stream helpers for jsdom tests. */
import { vi } from 'vitest';

export function createMockContext(): CanvasRenderingContext2D {
  const gradient = { addColorStop: () => undefined };
  const pattern = { setTransform: () => undefined };
  const context: Record<string, unknown> = {
    canvas: { width: 640, height: 360 },
    font: '16px sans-serif',
    globalAlpha: 1,
    globalCompositeOperation: 'source-over',
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    shadowBlur: 0,
    shadowColor: '',
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    textAlign: 'left',
    textBaseline: 'alphabetic',
    filter: 'none',
    save: () => undefined,
    restore: () => undefined,
    beginPath: () => undefined,
    closePath: () => undefined,
    moveTo: () => undefined,
    lineTo: () => undefined,
    arc: () => undefined,
    arcTo: () => undefined,
    ellipse: () => undefined,
    rect: () => undefined,
    roundRect: () => undefined,
    quadraticCurveTo: () => undefined,
    bezierCurveTo: () => undefined,
    fill: () => undefined,
    stroke: () => undefined,
    fillRect: () => undefined,
    strokeRect: () => undefined,
    clearRect: () => undefined,
    clip: () => undefined,
    translate: () => undefined,
    rotate: () => undefined,
    scale: () => undefined,
    transform: () => undefined,
    setTransform: () => undefined,
    resetTransform: () => undefined,
    setLineDash: () => undefined,
    measureText(text: string) {
      const size = Number((String(context.font).match(/(\d+(?:\.\d+)?)px/) ?? [])[1] ?? 16);
      return { width: [...text].length * size * 0.55 };
    },
    fillText: () => undefined,
    strokeText: () => undefined,
    drawImage: () => undefined,
    createLinearGradient: () => gradient,
    createRadialGradient: () => gradient,
    createConicGradient: () => gradient,
    createPattern: () => pattern,
    getImageData: (_x: number, _y: number, width: number, height: number) => ({
      data: new Uint8ClampedArray(Math.max(1, width * height * 4)),
      width,
      height,
    }),
    putImageData: () => undefined,
    createImageData: (width: number, height: number) => ({
      data: new Uint8ClampedArray(Math.max(1, width * height * 4)),
      width,
      height,
    }),
  };
  return context as unknown as CanvasRenderingContext2D;
}

export function createFakeTrack(): MediaStreamTrack {
  return {
    stop: vi.fn(),
    clone() {
      return createFakeTrack();
    },
    kind: 'audio',
  } as unknown as MediaStreamTrack;
}

export function createFakeStream(): MediaStream {
  const tracks: MediaStreamTrack[] = [createFakeTrack()];
  return {
    getTracks: () => tracks,
    getVideoTracks: () => tracks,
    getAudioTracks: () => tracks,
    addTrack: (track: MediaStreamTrack) => tracks.push(track),
    removeTrack: () => undefined,
  } as unknown as MediaStream;
}
