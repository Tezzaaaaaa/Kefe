/* Adopt KEFE's contextual lyric/visualiser settings panel into the shadcn/ui
   Radix Popover. workspace-state.js remains responsible for creating the panel,
   forwarding values and closing it; this module owns placement, collision handling,
   portal layering and the dismiss layer. */
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { Popover, PopoverAnchor, PopoverContent } from '../components/ui/popover.js';

const h = React.createElement;
const mounted = new Map();

function findTrigger() {
  return document.querySelector('#kefeFloatingToolbar button[aria-label="Lyric effect and text style"]');
}

function unmount(panel) {
  const entry = mounted.get(panel);
  if (!entry) return;
  mounted.delete(panel);
  queueMicrotask(() => {
    if (panel.parentNode) panel.remove();
    try { entry.root.unmount(); } catch (_) {}
    entry.host.remove();
  });
}

function adopt(panel) {
  if (mounted.has(panel) || !panel.isConnected) return;
  const trigger = findTrigger();
  if (!trigger) return;
  const container = document.fullscreenElement || document.body;
  const host = document.createElement('span');
  host.className = 'shad-context-popover-host';
  container.appendChild(host);
  const anchorRef = { current: trigger };

  function ContextPopover() {
    const attach = React.useCallback(node => {
      if (node && panel.parentNode !== node) node.appendChild(panel);
    }, []);
    return h(Popover, {
      open: true,
      onOpenChange(next) {
        if (next && panel.isConnected) return;
        if (panel.isConnected) trigger.click();
        else unmount(panel);
      },
    },
      h(PopoverAnchor, { virtualRef: anchorRef }),
      h(PopoverContent, {
        container,
        side: 'bottom',
        align: 'center',
        sideOffset: 8,
        collisionPadding: 8,
        avoidCollisions: true,
        className: 'shad-context-popover',
        onOpenAutoFocus: event => event.preventDefault(),
        onCloseAutoFocus: event => event.preventDefault(),
      }, h('div', { ref: attach, style: { display: 'contents' } }))
    );
  }

  let root;
  flushSync(() => { root = createRoot(host); root.render(h(ContextPopover)); });
  mounted.set(panel, { root, host });
}

function scan(node) {
  if (!(node instanceof Element)) return;
  if (node.matches('.kft-context-popover')) adopt(node);
  node.querySelectorAll('.kft-context-popover').forEach(adopt);
}

function start() {
  document.querySelectorAll('.kft-context-popover').forEach(adopt);
  new MutationObserver(records => {
    for (const record of records) {
      record.addedNodes.forEach(node => { if (node instanceof Element) scan(node); });
      record.removedNodes.forEach(node => {
        if (!(node instanceof Element)) return;
        if (node.matches('.kft-context-popover')) unmount(node);
        node.querySelectorAll('.kft-context-popover').forEach(unmount);
      });
    }
  }).observe(document.body, { childList: true, subtree: true });
}

if (typeof window !== 'undefined') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
  else start();
}
