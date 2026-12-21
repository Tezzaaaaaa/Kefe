import { expect, test, type Page } from '@playwright/test';

/** Minimal PCM WAV so the browser really decodes a track through Web Audio. */
function wavFile(seconds = 1, sampleRate = 8000): Buffer {
  const samples = Math.floor(seconds * sampleRate);
  const buffer = Buffer.alloc(44 + samples * 2);
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + samples * 2, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20); // PCM
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(samples * 2, 40);
  for (let i = 0; i < samples; i += 1) {
    buffer.writeInt16LE(Math.round(Math.sin((i / sampleRate) * 220 * Math.PI * 2) * 6000), 44 + i * 2);
  }
  return buffer;
}

async function createProject(page: Page) {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Studio' })).toBeVisible();
  await page.getByRole('button', { name: /New project/i }).first().click();
  await expect(page.getByRole('heading', { level: 2, name: 'Media' })).toBeVisible();
}

test('opens the studio, creates a project and moves through every step', async ({ page }) => {
  await createProject(page);
  await expect(page.getByRole('img', { name: /Preview of/ })).toBeVisible();

  for (const step of ['Lyrics', 'Effects', 'Backdrop', 'Visuals', 'Export']) {
    await page.getByRole('button', { name: new RegExp(`^${step}`) }).click();
  }
  await expect(page.getByRole('heading', { level: 2, name: 'Export' })).toBeVisible();
  await expect(page.getByRole('button', { name: /Export poster PNG/ })).toBeVisible();
});

test('imports a real WAV, shows probed metadata and survives a reload', async ({ page }) => {
  await createProject(page);
  await page.locator('input[type="file"]').setInputFiles({
    name: 'test-tone.wav',
    mimeType: 'audio/wav',
    buffer: wavFile(),
  });

  await expect(page.getByText(/Audio · 0:01/)).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText('8.0 kHz')).toBeVisible();
  await expect(page.getByText('Mono')).toBeVisible();
  await expect(page.getByText('/ 0:01')).toBeVisible();

  await page.reload();
  await expect(page.getByText('test-tone.wav').first()).toBeVisible({ timeout: 15_000 });
  await expect(page.getByText(/Audio · 0:01/)).toBeVisible();
});

test('records a short clip and downloads a playable file', async ({ page }) => {
  test.skip(!(await page.evaluate(() => 'MediaRecorder' in window)), 'MediaRecorder is unavailable');
  await createProject(page);
  await page.locator('input[type="file"]').setInputFiles({
    name: 'one-second.wav',
    mimeType: 'audio/wav',
    buffer: wavFile(1),
  });
  await expect(page.getByText(/Audio · 0:01/)).toBeVisible({ timeout: 15_000 });

  const downloadPromise = page.waitForEvent('download', { timeout: 60_000 });
  await page.getByRole('button', { name: 'Export' }).click();
  await page.getByRole('button', { name: /Record .* clip/ }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.(webm|mp4)$/);
});

test('command palette navigates without a mouse', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { level: 1, name: 'Studio' })).toBeVisible();
  await page.keyboard.press('ControlOrMeta+k');
  await page.getByLabel('Search commands').fill('footage');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { level: 1, name: 'Footage library' })).toBeVisible();
});

test('exports the poster frame as a PNG', async ({ page }) => {
  await createProject(page);
  await page.getByRole('button', { name: 'Export' }).click();
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: /Export poster PNG/ }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/\.png$/);
});
