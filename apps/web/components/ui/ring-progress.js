// shadcn-style circular liquid-fill progress with percentage; KEFE CSS replaces Tailwind.
import * as React from 'react';
import * as Primitive from '@radix-ui/react-progress';

const h = React.createElement;
const RING = 'M60 6 a54 54 0 1 1 0 108 a54 54 0 1 1 0 -108';
// Two 60-unit periods wider than the circle, so sliding by 60 loops without a seam.
const WAVE = 'M0 0 q15 -5 30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 t30 0 V130 H0 Z';

export function RingProgress({ value = 0, valueId, className = '', ...props }) {
  const percent = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
  const clip = `liquid${React.useId().replace(/:/g, '')}`;
  return h(Primitive.Root, { 'data-slot': 'progress', value: percent, max: 100, className: `shad-ring ${className}`.trim(), ...props },
    h('svg', { viewBox: '0 0 120 120', 'aria-hidden': true, focusable: 'false' },
      h('defs', null, h('clipPath', { id: clip }, h('circle', { cx: 60, cy: 60, r: 47 }))),
      h('circle', { className: 'shad-liquid-well', cx: 60, cy: 60, r: 47 }),
      percent > 0 && h('g', { clipPath: `url(#${clip})` },
        h('g', { className: 'shad-liquid-level', style: { transform: `translateY(${112 - percent * 1.06}px)` } },
          h('path', { className: 'shad-liquid-wave shad-liquid-wave--back', d: WAVE }),
          h('path', { className: 'shad-liquid-wave', d: WAVE }))),
      h('path', { className: 'shad-ring-track', d: RING }),
      percent > 0 && h('path', { className: 'shad-ring-indicator', d: RING, pathLength: 100, strokeDasharray: `${percent} 100` })),
    h('strong', { className: 'shad-ring-value', id: valueId }, `${percent}%`));
}
