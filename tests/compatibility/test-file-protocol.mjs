import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import {
  runFfmpegNative,
  runFfprobeNative,
  verifyDecodableNative,
} from '../scripts/media-helpers.mjs';

const reportsDir = path.resolve('test-reports');
fs.mkdirSync(reportsDir, { recursive: true });

async function main() {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sonora-file-proto-test-'));
  let browser;
  const pageErrors = [];
  const consoleErrors = [];

  try {
    const mkvPath = path.join(workDir, 'desktop_doubleclick.mkv');
    runFfmpegNative([
      '-f', 'lavfi', '-i', 'testsrc=duration=2:size=320x240:rate=24',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2:sample_rate=48000',
      '-ac', '2', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac',
      mkvPath,
    ]);

    browser = await chromium.launch({
      channel: process.env.CI ? undefined : 'chrome',
      headless: true,
    });
    const context = await browser.newContext({ acceptDownloads: true });
    const page = await context.newPage();

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    // 1. Test double-clicking root index.html via file://
    const rootHtmlUrl = `file:///${path.resolve('index.html').replace(/\\/g, '/')}`;
    await page.goto(rootHtmlUrl);
    await page.getByRole('heading', { name: /Your Videos\. Their Sound\./i }).waitFor({
      state: 'visible',
      timeout: 15_000,
    });

    const redirectedUrl = page.url();

    // 2. Test full MKV -> MP3 320 kbps extraction & download directly under file://
    await page.getByTestId('video-file-input').setInputFiles(mkvPath);
    await page.getByTestId('format-selector').waitFor({ state: 'visible', timeout: 30_000 });
    await page.getByTestId('format-option-mp3').click();
    await page.getByTestId('extract-audio-btn').click();
    await page.getByTestId('completion-panel').waitFor({ state: 'visible', timeout: 30_000 });

    const dlPromise = page.waitForEvent('download');
    await page.getByTestId('download-audio-btn').click();
    const dl = await dlPromise;
    const saved = path.join(workDir, dl.suggestedFilename());
    await dl.saveAs(saved);

    const dec = verifyDecodableNative(saved);
    const probe = runFfprobeNative(saved);
    const audio = probe.streams.find((s) => s.codec_type === 'audio');

    const result = {
      generatedAt: new Date().toISOString(),
      rootHtmlUrl,
      redirectedUrl,
      status:
        pageErrors.length === 0 &&
        dec.ok &&
        audio?.codec_name === 'mp3'
          ? 'PASS'
          : 'FAIL',
      pageErrors,
      consoleErrors,
      downloadedFileName: dl.suggestedFilename(),
      downloadedBytes: fs.statSync(saved).size,
      codec: audio?.codec_name,
      sampleRate: Number(audio?.sample_rate),
      decodable: dec.ok,
    };

    fs.writeFileSync(path.join(reportsDir, 'file-protocol.json'), JSON.stringify(result, null, 2));
    console.log('[FILE PROTOCOL TEST]', result);

    if (result.status !== 'PASS') {
      process.exit(1);
    }
  } finally {
    if (browser) await browser.close();
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
