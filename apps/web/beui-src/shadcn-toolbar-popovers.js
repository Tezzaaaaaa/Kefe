/* The floating toolbar builds its panel popovers imperatively and owns their
   open/close lifetime, focus restore and outside-pointer dismissal. This bridge
   adopts each panel shell into a real shadcn/ui (Radix) Popover anchored to its
   trigger, so positioning, collision, portalling and the dismiss layer come from
   the component instead of the toolbar's hand-rolled placement. The panel node
   itself — with its role="dialog", controls and listeners — is moved into the
   Popover content unchanged and handed back to the toolbar on close. The
   right-click context popover keeps its own positioning and is excluded. */
import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { Popover, PopoverAnchor, PopoverContent } from '../components/ui/popover.js';

const h = React.createElement;
const adopted = new Map();

function findTrigger() {
  return document.querySelector('#kefeFloatingToolbar button[aria-haspopup="dialog"][aria-expanded="true"]');
}

function unmount(pop) {
  const entry = adopted.get(pop);
  if (!entry) return;
  adopted.delete(pop);
  delete pop.dataset.shadcnPopover;
  pop.classList.remove('shad-kft-popover-inner');
  /* Defer: Radix may still be processing the dismiss event that triggered this.
     Detach the adopted panel first so React unmounts an empty content slot and
     never tries to remove a node the toolbar already took back. */
  queueMicrotask(() => {
    if (pop.parentNode) pop.parentNode.removeChild(pop);
    try { entry.root.unmount(); } catch (_) { /* already torn down */ }
    entry.host.remove();
  });
}

function adopt(pop, trigger) {
  if (adopted.has(pop) || !trigger) return;
  const container = document.fullscreenElement || document.body;
  const host = document.createElement('span');
  host.className = 'shad-kft-popover-host';
  container.appendChild(host);

  const width = pop.style.width || '';
  const anchorRef = { current: trigger };
  pop.dataset.shadcnPopover = 'true';
  pop.classList.add('shad-kft-popover-inner');

  function ToolbarPopover() {
    const slotRef = React.useRef(null);
    const attach = React.useCallback(node => {
      slotRef.current = node;
      if (node && pop.parentNode !== node) node.appendChild(pop);
    }, []);
    return h(
      Popover,
      {
        open: true,
        onOpenChange(next) {
          if (next) return;
          /* The toolbar's own capture-phase pointer handler usually closes the
             panel first. If Radix dismisses while the panel is still mounted,
             close it through the toolbar so its internal state and aria-expanded
             stay correct, then restore focus to the panel trigger. */
          if (pop.isConnected) {
            trigger.click();
            trigger.focus({ preventScroll: true });
          } else unmount(pop);
        },
      },
      h(PopoverAnchor, { virtualRef: anchorRef }),
      h(
        PopoverContent,
        {
          container,
          side: 'bottom',
          align: 'center',
          sideOffset: 6,
          className: 'shad-kft-popover',
          style: width ? { width } : undefined,
          onOpenAutoFocus: event => event.preventDefault(),
          onCloseAutoFocus: event => event.preventDefault(),
          onFocusOutside: event => event.preventDefault(),
          onEscapeKeyDown(event) {
            /* Toolbar Selects and Popovers use separate React roots, so Radix
               cannot share its dismissable-layer stack. Keep Escape in an open
               Select from also dismissing the containing toolbar panel. */
            if (document.querySelector('.kft-select-content[data-state="open"]')) {
              event.preventDefault();
            }
          },
        },
        h('div', { ref: attach, style: { display: 'contents' } })
      )
    );
  }

  let root;
  flushSync(() => { root = createRoot(host); root.render(h(ToolbarPopover)); });
  adopted.set(pop, { root, host });
}

function scan(node) {
  if (!(node instanceof Element)) return;
  const panels = [];
  if (node.matches('.kft-panel:not(.kft-context-popover)')) panels.push(node);
  node.querySelectorAll('.kft-panel:not(.kft-context-popover)').forEach(panel => panels.push(panel));
  for (const panel of panels) {
    if (adopted.has(panel) || !panel.isConnected) continue;
    adopt(panel, findTrigger());
  }
}

function reconcile() {
  for (const pop of adopted.keys()) {
    if (!pop.isConnected) unmount(pop);
  }
}

function start() {
  document.querySelectorAll('.kft-panel:not(.kft-context-popover)').forEach(panel => {
    if (panel.isConnected) adopt(panel, findTrigger());
  });
  new MutationObserver(records => {
    for (const record of records) record.addedNodes.forEach(scan);
    queueMicrotask(reconcile);
  }).observe(document.body, { childList: true, subtree: true });
}

if (typeof window !== 'undefined') {
  if (document.readyState === 'complete') start();
  else window.addEventListener('load', start, { once: true });
}
