  // Dock the toolbar immediately below the preview stage, attached to its lower edge.
  function mountRoot() {
    const preview = stage.closest('.kefe-preview');
    root.classList.remove('is-floating', 'is-fullscreen', 'is-preview-overlay');
    root.classList.add('is-preview-docked');
    root.style.left = ''; root.style.top = '';
    if (preview && root.parentNode !== preview) preview.insertBefore(root, stage.nextSibling);
    ghost.hidden = true;
    if (ghost.isConnected) ghost.remove();
  }