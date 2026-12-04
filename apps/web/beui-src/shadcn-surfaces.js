/* Remaining editor surfaces as shadcn components:
   - Card semantics on the step-flow header, quick reel, background-carousel
     cards and the lyrics tool bar (in place, so classic scripts keep their nodes);
   - live shadcn Badge for the step counter, carousel counter/kind chips and the
     effect-search status;
   - a real Radix Progress for the suggestion loader, mirrored from the native
     fill the classic loader animates.
   Nothing is re-rendered around the classic state; badges observe their own text
   and the progress observes the native fill width. */
import * as React from 'react';
import { createRoot, hydrateRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { Badge } from '../components/ui/badge.js';
import { Progress } from '../components/ui/progress.js';

const h = React.createElement;

/* ── Card surfaces (in place, idempotent) ─────────────────────────────────── */
const CARD_SELECTOR = '#kefeQuickReel, .kbc-card, .kefe-lyrics-tools';
function asCard(el) {
  if (!(el instanceof HTMLElement) || el.dataset.shadcnCardMounted) return;
  el.classList.add('shad-card');
  el.dataset.slot = 'card';
  el.dataset.shadcnCardMounted = 'true';
}

/* ── Live Badge ───────────────────────────────────────────────────────────── */
const badgeMounted = new WeakSet();
const BADGE_SKIP_ATTRS = new Set(['class', 'data-slot', 'data-variant', 'data-badge-class']);
function badgeAttrs(node) {
  const props = {};
  for (const attribute of node.attributes) {
    if (BADGE_SKIP_ATTRS.has(attribute.name)) continue;
    props[attribute.name] = attribute.name === 'hidden' ? true : attribute.value;
  }
  return props;
}
function MutableBadge({ node, variant, baseClass, initial }) {
  const mountedRef = React.useRef(false);
  const htmlRef = React.useRef({ __html: initial.html });
  const [, redraw] = React.useReducer(value => value + 1, 0);
  React.useLayoutEffect(() => {
    mountedRef.current = true;
    const observer = new MutationObserver(() => redraw());
    observer.observe(node, { childList: true, subtree: true, characterData: true, attributes: true });
    return () => observer.disconnect();
  }, [node]);
  const html = mountedRef.current ? node.innerHTML : initial.html;
  const attrs = mountedRef.current ? badgeAttrs(node) : initial.attrs;
  if (htmlRef.current.__html !== html) htmlRef.current = { __html: html };
  return h(Badge, { variant, className: baseClass, ...attrs, dangerouslySetInnerHTML: htmlRef.current });
}
function mountBadge(node, variant) {
  if (!(node instanceof HTMLElement) || badgeMounted.has(node) || !node.parentNode) return;
  badgeMounted.add(node);
  const host = document.createElement('span');
  host.className = 'shad-badge-host';
  node.parentNode.insertBefore(host, node);
  host.appendChild(node);
  const baseClass = node.className;
  node.className = `shad-badge shad-badge--${variant} ${baseClass}`.replace(/\s+/g, ' ').trim();
  node.dataset.slot = 'badge';
  node.dataset.variant = variant;
  const initial = { html: node.innerHTML, attrs: badgeAttrs(node) };
  flushSync(() => hydrateRoot(host, h(MutableBadge, { node, variant, baseClass, initial })));
}

/* ── Suggestion loader → Radix Progress ───────────────────────────────────── */
const progressMounted = new WeakSet();
function mountProgress(loader) {
  if (!(loader instanceof HTMLElement) || progressMounted.has(loader)) return;
  const track = loader.querySelector('.kefe-percent-track');
  const fill = loader.querySelector('.kefe-percent-fill');
  if (!track || !fill || !track.parentNode) return;
  progressMounted.add(loader);
  track.hidden = true;
  const host = document.createElement('span');
  host.className = 'shad-progress-host';
  track.parentNode.insertBefore(host, track.nextSibling);
  const readValue = () => Math.max(0, Math.min(100, parseFloat(fill.style.width) || 0));
  function LoaderProgress() {
    const [value, setValue] = React.useState(readValue);
    React.useLayoutEffect(() => {
      const observer = new MutationObserver(() => setValue(readValue()));
      observer.observe(fill, { attributes: true, attributeFilter: ['style'] });
      return () => observer.disconnect();
    }, []);
    return h(Progress, { value, 'aria-label': 'Loading', className: 'shad-percent-progress' });
  }
  flushSync(() => createRoot(host).render(h(LoaderProgress)));
}

/* ── Scan ─────────────────────────────────────────────────────────────────── */
function scan(root) {
  if (!(root instanceof Element) && root !== document) return;
  const scope = root === document ? document : root;
  const cards = [];
  if (scope instanceof Element && scope.matches(CARD_SELECTOR)) cards.push(scope);
  scope.querySelectorAll(CARD_SELECTOR).forEach(el => cards.push(el));
  cards.forEach(asCard);

  const stepCount = scope.querySelector('.kefe-step-count');
  if (stepCount) mountBadge(stepCount, 'secondary');
  const kbcCount = scope.querySelector('.kbc-count');
  if (kbcCount) mountBadge(kbcCount, 'outline');
  const effectStatus = scope.querySelector('.kefe-effect-search-status');
  if (effectStatus) mountBadge(effectStatus, 'outline');
  scope.querySelectorAll('.kbc-badge').forEach(el => mountBadge(el, 'secondary'));

  const loader = scope.querySelector('.kefe-percent-loader');
  if (loader) mountProgress(loader);
}

function start() {
  scan(document);
  new MutationObserver(records => {
    for (const record of records) record.addedNodes.forEach(node => { if (node instanceof Element) scan(node); });
  }).observe(document.body, { childList: true, subtree: true });
}

if (typeof window !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
}
