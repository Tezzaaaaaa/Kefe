// shadcn-style smoke bar progress: drifting soft edge, label left, percentage right.
import * as React from 'react';
import * as Primitive from '@radix-ui/react-progress';
import { smokeTile } from './smoke-tile.js';

const h = React.createElement;
// Only transforms animate, so the drift stays smooth while the main thread is busy encoding.
const smoke = (modifier, seed) => {
  const image = `url(${smokeTile(seed)})`;
  return h('div', { className: `shad-load-smoke ${modifier}`, style: { maskImage: image, WebkitMaskImage: image } });
};

export function BarProgress({ value = 0, title, detail, stageId, valueId, className = '', ...props }) {
  const percent = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
  return h('div', { className: `shad-load ${className}`.trim() },
    h(Primitive.Root, { 'data-slot': 'progress', value: percent, max: 100, className: 'shad-load-track', ...props },
      percent > 0 && h('div', { className: 'shad-load-fill', style: { transform: `translateX(${percent - 100}%)` }, 'aria-hidden': true },
        smoke('shad-load-smoke--far', 3),
        smoke('shad-load-smoke--mid', 41),
        smoke('', 17))),
    h('div', { className: 'shad-load-text', id: stageId },
      h('strong', null, title),
      detail && h('span', null, detail)),
    h('strong', { className: 'shad-load-value', id: valueId }, `${percent}%`));
}
