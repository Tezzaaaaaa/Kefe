// shadcn-style liquid bar progress: ragged moving edge, label left, percentage right.
import * as React from 'react';
import * as Primitive from '@radix-ui/react-progress';

const h = React.createElement;
// Ragged edges that repeat every 72 units, so sliding by 72 loops without a seam.
const tile = y => `C9 ${y + 4} 4 ${y + 9} 11 ${y + 15} S20 ${y + 22} 9 ${y + 29} S3 ${y + 38} 13 ${y + 45} S16 ${y + 53} 7 ${y + 58} S5 ${y + 68} 8 ${y + 72}`;
const EDGE = `M0 0 H8 ${tile(0)} ${tile(72)} ${tile(144)} H0 Z`;

export function BarProgress({ value = 0, title, detail, stageId, valueId, className = '', ...props }) {
  const percent = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
  const edge = modifier => h('svg', { className: `shad-load-edge ${modifier}`, viewBox: '0 0 24 72', preserveAspectRatio: 'none' }, h('path', { d: EDGE }));
  return h('div', { className: `shad-load ${className}`.trim() },
    h(Primitive.Root, { 'data-slot': 'progress', value: percent, max: 100, className: 'shad-load-track', ...props },
      percent > 0 && h('div', { className: 'shad-load-fill', style: { width: `${percent}%` }, 'aria-hidden': true },
        percent < 100 && edge('shad-load-edge--soft'),
        percent < 100 && edge(''))),
    h('div', { className: 'shad-load-text', id: stageId },
      h('strong', null, title),
      detail && h('span', null, detail)),
    h('strong', { className: 'shad-load-value', id: valueId }, `${percent}%`));
}
