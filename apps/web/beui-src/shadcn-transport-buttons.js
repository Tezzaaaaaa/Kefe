/* Hydrate the existing playback buttons with shadcn Button and Radix Tooltip.
   The actual button elements are retained so the classic editor's listeners and
   references keep working, including while the transport moves into fullscreen.
   The live icon/label swaps (play ↔ pause) are mirrored through an observer
   redraw, exactly like the header actions. */
import * as React from 'react';
import { hydrateRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { Button } from '../components/ui/button.js';
import { TooltipProvider, Tooltip, TooltipTrigger, TooltipContent } from '../components/ui/tooltip.js';

const h = React.createElement;
const SKIP_ATTRS = new Set(['class', 'data-slot', 'data-variant', 'data-size', 'data-state', 'aria-describedby']);

function readProps(button, variant) {
  const attributes = {};
  for (const attribute of button.attributes) {
    if (SKIP_ATTRS.has(attribute.name)) continue;
    attributes[attribute.name] = attribute.name === 'disabled' || attribute.name === 'hidden' ? true : attribute.value;
  }
  return {
    variant,
    className: button.className.replace(/\bshad-btn(?:--\S+)?\b/g, '').replace(/\s+/g, ' ').trim(),
    tip: button.getAttribute('aria-label') || button.getAttribute('title') || '',
    html: button.innerHTML,
    attributes,
  };
}

function TransportButton({ button, initial }) {
  const mountedRef = React.useRef(false);
  const htmlRef = React.useRef({ __html: initial.html });
  const [, redraw] = React.useReducer(value => value + 1, 0);

  React.useLayoutEffect(() => {
    mountedRef.current = true;
    const observer = new MutationObserver(() => redraw());
    observer.observe(button, { attributes: true, childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [button]);

  const snap = mountedRef.current ? readProps(button, initial.variant) : initial;
  if (htmlRef.current.__html !== snap.html) htmlRef.current = { __html: snap.html };

  const element = h(Button, {
    variant: snap.variant,
    size: 'icon',
    className: snap.className,
    ...snap.attributes,
    dangerouslySetInnerHTML: htmlRef.current,
  });
  if (!snap.tip) return element;
  return h(Tooltip, null, h(TooltipTrigger, { asChild: true }, element), h(TooltipContent, { side: 'top' }, snap.tip));
}

function mountTransport() {
  const transport = document.querySelector('.kefe-transport');
  if (!transport || transport.dataset.shadcnHydrated || transport.children.length !== 2) return;
  const buttons = Array.from(transport.children);
  if (buttons[0].id !== 'playButton' || buttons[1].id !== 'restartButton') return;
  const elements = buttons.map((button, index) => {
    const variant = index === 0 ? 'default' : 'outline';
    const initial = readProps(button, variant);
    button.className = `shad-btn shad-btn--${variant === 'outline' ? 'outline' : 'primary'} shad-btn--icon ${initial.className}`.replace(/\s+/g, ' ').trim();
    button.dataset.slot = 'button';
    button.dataset.variant = variant;
    button.dataset.size = 'icon';
    if (initial.tip) button.dataset.state = 'closed';
    return h(TransportButton, { key: button.id, button, initial });
  });
  // React hydration requires exact children; discard only formatting whitespace.
  Array.from(transport.childNodes).forEach(node => {
    if (node.nodeType === Node.TEXT_NODE && !node.textContent.trim()) node.remove();
  });
  flushSync(() => hydrateRoot(transport, h(TooltipProvider, null, ...elements)));
  transport.dataset.shadcnHydrated = 'true';
}
if (typeof window !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mountTransport, { once: true });
  else mountTransport();
}
