/** Browser download helpers shared by project, lyric and export features. */
export function downloadBlob(filename: string, blob: Blob): void {
  const url = URL.createObjectURL(blob);
  triggerDownload(filename, url);
  if (url.startsWith('blob:')) setTimeout(() => URL.revokeObjectURL(url), 4000);
}

export function downloadTextFile(filename: string, contents: string, type = 'application/json'): void {
  downloadBlob(filename, new Blob([contents], { type }));
}

export function triggerDownload(filename: string, url: string): void {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
}

export function createFileName(base: string, extension: string): string {
  const safe = base
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'kefe-composition';
  return `${safe}.${extension}`;
}
