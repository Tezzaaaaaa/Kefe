/* shadcn/ui Button for every remaining native editor button, including the
   ones classic scripts create at runtime (lyric timing rows, suggestions,
   auto-sync, quick reel, background carousel, step flow, section disclosures).
   The original button element stays the source of truth for state and events:
   it is hydrated in place inside a display:contents host, never replaced, and
   the bridge unmounts cleanly when the classic script removes or moves it.
   Icon-only buttons also receive a real Radix Tooltip, matching the header and
   dock actions. Controls that already belong to another shadcn bridge (switch,
   select, tabs, toggle groups, effect gallery, toolbar, Find Your Song carousel)
   are deliberately left to their own modules. */
import * as React from 'react';
import { hydrateRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { Button } from '../components/ui/button.js';
import { TooltipProvider, Tooltip, TooltipTrigger, TooltipContent } from '../components/ui/tooltip.js';

const h = React.createElement;
const mounted = new Map();

/* Containers whose buttons are owned by other bridges or by React already. */
const EXCLUDED_CONTAINERS = [
  '.kefe-sidebar', '.kefe-workspace-dock', '.kefe-transport', '.kefe-volume-control',
  '#kefeFloatingToolbar', '.kft-popover', '.kft-backing', '.kft-tip', '.kft-shad-select-host',
  '.shad-settings-root', '[data-slot="dialog-content"]', '[data-slot="alert"]',
  '#kefeCarousel', '.kefe-car-card', '.kefe-sync-guide-actions',
  '.kefe-tabs', '.kefe-workspace-tabs-mount', '.kefe-subtabs-mount',
  '.kefe-vis-tabs', '.shad-vis-tabs-host', '.shad-vis-backing-controls', '.kv-gallery', '.kefe-vis-view',
  '.kefe-fluted-modes', '.kefe-liquid-glass-modes', '.kefe-slow-light-scenes', '.kefe-fluid-presets', '.kefe-shader-vis-presets',
  '.kefe-fluid-palettes', '.kefe-gradient-palettes',
  '.shad-btn-host', '.shad-lyric-action-host', '.kft-shad-control-host', '.shad-media-card-host',
  '.kefe-switch-host', '.kefe-checkbox-host', '.shad-lyric-display-host', '.shad-vis-toggle-host',
  '.shad-select-host', '.kefe-select-host', '.shad-slider-host', '.kefe-dd',
  '[data-shadcn-backing]', '[data-shadcn-vis-toggle-host]',
].join(',');

/* Buttons that are themselves composite controls, not plain actions. */
const EXCLUDED_BUTTONS = [
  '.kefe-switch', '.kv-power-switch', '.kefe-vis-option-power',
  '.kefe-lyric-effect-option', '.kefe-font-option', '.kefe-background-effect-card', '.kefe-car-card',
  '.kefe-section', '.kbc-dot', '.kefe-seg-btn', '.kefe-seg-item', '.kefe-gradient-chip',
  '.kefe-style-swatch',
].join(',');

const SKIP_ROLES = new Set(['switch', 'radio', 'tab', 'option', 'checkbox', 'menuitem', 'menuitemradio', 'menuitemcheckbox']);
const ICON_GLYPHS = /^[‹›←→↑↓·•×✕]$/;

function isIconOnly(button) {
  const text = button.textContent.trim();
  return !text || ICON_GLYPHS.test(text);
}

function variantFor(button) {
  if (button.classList.contains('primary') || button.classList.contains('kefe-step-next') || button.id === 'kqrExport') return 'default';
  if (button.classList.contains('kefe-step-dot') || isIconOnly(button)) return 'ghost';
  return 'outline';
}

function sizeFor(button) {
  if (isIconOnly(button)) return 'icon';
  if (button.classList.contains('kefe-mini') || button.classList.contains('kefe-step-preview')) return 'sm';
  return 'default';
}

function readStyle(node) {
  if (!node.style || !node.style.length) return undefined;
  const entries = [];
  for (let i = 0; i < node.style.length; i++) {
    const prop = node.style[i];
    entries.push([prop, node.style.getPropertyValue(prop)]);
  }
  node.setAttribute('style', entries.map(([name, value]) => `${name}:${value}`).join(';'));
  return Object.fromEntries(entries.map(([key, value]) => [
    key.startsWith('--') ? key : key.replace(/-([a-z])/g, (_, ch) => ch.toUpperCase()),
    value,
  ]));
}

function readProps(button, variant, size) {
  const attributes = {};
  for (const attribute of button.attributes) {
    if (['class', 'style', 'data-slot', 'data-variant', 'data-size', 'data-state', 'aria-describedby'].includes(attribute.name)) continue;
    const key = attribute.name === 'tabindex' ? 'tabIndex' : attribute.name;
    attributes[key] = attribute.name === 'disabled' || attribute.name === 'hidden' ? true : attribute.value;
  }
  const style = readStyle(button);
  if (style) attributes.style = style;
  return {
    variant,
    size,
    className: button.className.replace(/\bshad-btn(?:--\S+)?\b/g, '').replace(/\s+/g, ' ').trim(),
    tip: button.getAttribute('aria-label') || button.getAttribute('title') || '',
    html: button.innerHTML,
    attributes,
  };
}

/* Icon buttons keep their live icon/label mutations (play/pause style swaps,
   aria-expanded, disabled) through the same observer redraw the header uses. */
function IconTooltipButton({ button, initial }) {
  const mountedRef = React.useRef(false);
  const htmlRef = React.useRef({ __html: initial.html });
  const [, redraw] = React.useReducer(value => value + 1, 0);

  React.useLayoutEffect(() => {
    mountedRef.current = true;
    const observer = new MutationObserver(() => redraw());
    observer.observe(button, { attributes: true, childList: true, subtree: true, characterData: true });
    return () => observer.disconnect();
  }, [button]);

  const snap = mountedRef.current ? readProps(button, initial.variant, initial.size) : initial;
  if (htmlRef.current.__html !== snap.html) htmlRef.current = { __html: snap.html };

  const element = h(Button, {
    variant: snap.variant,
    size: snap.size,
    className: snap.className,
    ...snap.attributes,
    dangerouslySetInnerHTML: htmlRef.current,
  });
  if (!snap.tip) return element;
  return h(Tooltip, null, h(TooltipTrigger, { asChild: true }, element), h(TooltipContent, { side: 'top' }, snap.tip));
}

function shouldMount(button) {
  if (!(button instanceof HTMLButtonElement) || !button.isConnected || button.dataset.shadcnHydrated) return false;
  if (button.dataset.slot && button.dataset.slot !== 'button') return false;
  if (SKIP_ROLES.has(button.getAttribute('role'))) return false;
  if (button.matches(EXCLUDED_BUTTONS)) return false;
  if (button.closest(EXCLUDED_CONTAINERS)) return false;
  return true;
}

function mount(button) {
  const variant = variantFor(button);
  const size = sizeFor(button);
  const initial = readProps(button, variant, size);
  const host = document.createElement('span');
  host.className = 'shad-button-host';
  button.parentNode.insertBefore(host, button);
  host.appendChild(button);

  button.className = `shad-btn shad-btn--${variant === 'default' ? 'primary' : variant} ${size === 'icon' ? 'shad-btn--icon' : size === 'sm' ? 'shad-btn--sm' : ''} ${initial.className}`.replace(/\s+/g, ' ').trim();
  button.dataset.slot = 'button';
  button.dataset.variant = variant;
  button.dataset.size = size;
  if (isIconOnly(button) && initial.tip) button.dataset.state = 'closed';

  const element = isIconOnly(button)
    ? h(TooltipProvider, null, h(IconTooltipButton, { button, initial }))
    : h(Button, { variant, size, className: initial.className, ...initial.attributes, dangerouslySetInnerHTML: { __html: initial.html } });

  let root;
  flushSync(() => { root = hydrateRoot(host, element); });
  button.dataset.shadcnHydrated = 'true';
  mounted.set(button, { host, destroy() {
    mounted.delete(button);
    /* The classic script may have already detached the button from its host.
       Put it back so React's unmount can remove its own child cleanly. */
    if (button.parentElement !== host) host.appendChild(button);
    root.unmount();
    host.remove();
    /* Let a button that the classic script re-appends later hydrate again. */
    delete button.dataset.shadcnHydrated;
    delete button.dataset.state;
  } });
}

function scan(node) {
  if (!(node instanceof Element)) return;
  if (node instanceof HTMLButtonElement && shouldMount(node)) mount(node);
  node.querySelectorAll('button').forEach(button => { if (shouldMount(button)) mount(button); });
}

function reconcile() {
  for (const [button, control] of mounted) {
    if (!button.isConnected) { control.destroy(); continue; }
    if (button.parentElement !== control.host) {
      button.parentNode.insertBefore(control.host, button);
      control.host.appendChild(button);
    }
  }
}

function start() {
  scan(document.body);
  new MutationObserver(records => {
    for (const record of records) record.addedNodes.forEach(scan);
    queueMicrotask(reconcile);
  }).observe(document.body, { childList: true, subtree: true });
}

if (typeof window !== 'undefined') {
  /* Start on load, after the dedicated bridges (lyric actions, media, disclosures,
     visualiser controls) have marked the controls they own, so this catch-all only
     hydrates the buttons that are still native. */
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
}
