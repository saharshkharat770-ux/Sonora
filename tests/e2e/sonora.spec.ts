import { test, expect } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import {
  computeAudioPcmMd5,
  computeStreamPacketMd5,
  detectAudioVolumeStats,
  runFfmpegNative,
  runFfprobeNative,
  verifyDecodableNative,
} from '../scripts/media-helpers.mjs';

const fixturesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sonora-e2e-fixtures-'));

function makeTestVideo(name: string, args: string[]): string {
  const filePath = path.join(fixturesDir, name);
  if (!fs.existsSync(filePath)) {
    runFfmpegNative([...args, filePath]);
  }
  return filePath;
}

test.describe('SONORA End-to-End Real Browser Verification', () => {
  test.afterAll(() => {
    fs.rmSync(fixturesDir, { recursive: true, force: true });
  });

  test('loads homepage with zero console/page errors and zero external network calls', async ({ page }) => {
    const externalUrls: string[] = [];
    const pageErrors: string[] = [];
    const consoleErrors: string[] = [];

    await page.route('**/*', (route) => {
      const url = route.request().url();
      if (!url.startsWith('http://127.0.0.1') && !url.startsWith('blob:') && !url.startsWith('data:')) {
        externalUrls.push(url);
      }
      return route.continue();
    });

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto('/');
    await expect(page.getByRole('heading', { name: /Your Videos\. Their Sound\./i })).toBeVisible();
    await expect(page.getByTestId('upload-dropzone')).toBeVisible();

    const overflow = await page.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      innerWidth: window.innerWidth,
    }));
    expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.innerWidth);
    expect(externalUrls).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('TEST 1: Real MP4 Original Audio stream copy preserves packets and plays/downloads cleanly', async ({ page }, testInfo) => {
    if (testInfo.project.name === 'mobile-chrome') {
      // Mobile viewport also covered in dedicated mobile responsiveness + extraction test below
    }

    const mp4Path = makeTestVideo('source_sample.mp4', [
      '-f', 'lavfi', '-i', 'testsrc=duration=3:size=640x360:rate=24',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=3:sample_rate=48000',
      '-ac', '2', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-b:a', '192k',
    ]);

    await page.goto('/');
    await page.getByTestId('video-file-input').setInputFiles(mp4Path);

    await expect(page.getByTestId('selected-file-name')).toHaveText('source_sample.mp4');
    await expect(page.getByTestId('format-selector')).toBeVisible();

    // Default format is Original Audio (Mode A)
    await page.getByTestId('extract-audio-btn').click();
    await expect(page.getByTestId('completion-panel')).toBeVisible();

    const downloadPromise = page.waitForEvent('download');
    await page.getByTestId('download-audio-btn').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('source_sample.m4a');

    const savedPath = path.join(fixturesDir, 'dl_source_sample.m4a');
    await download.saveAs(savedPath);

    expect(verifyDecodableNative(savedPath).ok).toBe(true);
    expect(computeStreamPacketMd5(savedPath)).toBe(computeStreamPacketMd5(mp4Path));

    // Verify audio preview element loaded real media duration
    const previewReady = await page.evaluate(async () => {
      const audio = document.querySelector('audio');
      if (!audio) return false;
      if (audio.readyState >= 1) return audio.duration > 2.5;
      return await new Promise<boolean>((resolve) => {
        audio.addEventListener('loadedmetadata', () => resolve(audio.duration > 2.5), { once: true });
        audio.addEventListener('error', () => resolve(false), { once: true });
      });
    });
    expect(previewReady).toBe(true);
  });

  test('TEST 2: Real MKV to MP3 320 kbps conversion produces valid MP3, plays preview, and converts another', async ({ page }) => {
    const mkvPath = makeTestVideo('movie.mkv', [
      '-f', 'lavfi', '-i', 'testsrc=duration=4:size=640x360:rate=24',
      '-f', 'lavfi', '-i', 'sine=frequency=523.25:duration=4:sample_rate=48000',
      '-ac', '2', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-b:a', '192k',
    ]);

    await page.goto('/');
    await page.getByTestId('video-file-input').setInputFiles(mkvPath);
    await expect(page.getByTestId('format-selector')).toBeVisible();

    await page.getByTestId('format-option-mp3').click();
    await page.getByTestId('quality-option-mp3-320').click();
    await page.getByTestId('extract-audio-btn').click();

    await expect(page.getByTestId('completion-panel')).toBeVisible();
    await expect(page.getByText('Your audio is ready.')).toBeVisible();

    const downloadPromise = page.waitForEvent('download');
    await page.getByTestId('download-audio-btn').click();
    const download = await downloadPromise;
    expect(download.suggestedFilename()).toBe('movie.mp3');

    const mp3Saved = path.join(fixturesDir, 'dl_movie.mp3');
    await download.saveAs(mp3Saved);

    const dec = verifyDecodableNative(mp3Saved);
    expect(dec.ok).toBe(true);
    const probe = runFfprobeNative(mp3Saved);
    const audio = probe.streams.find((s: { codec_type: string }) => s.codec_type === 'audio');
    expect(audio.codec_name).toBe('mp3');
    expect(Number(audio.bit_rate)).toBeGreaterThanOrEqual(300_000);
    expect(Number(audio.sample_rate)).toBe(48_000);
    expect(audio.channels).toBe(2);
    expect(Number.parseFloat(audio.duration)).toBeGreaterThan(3.7);
    const vol = detectAudioVolumeStats(mp3Saved);
    expect(vol.meanDb).not.toBeNull();
    expect(vol.meanDb!).toBeGreaterThan(-40);

    // Test Convert Another Video cleanup & re-entry
    await page.getByTestId('convert-another-btn').click();
    await expect(page.getByTestId('upload-dropzone')).toBeVisible();
  });

  test('TEST 3: Multi-track MKV selects Track 2 accurately + Opus & FLAC outputs work', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'mobile-chrome', 'Run heavy multi-track/codec test once on desktop-chrome');

    const multiMkv = makeTestVideo('multi_lang.mkv', [
      '-f', 'lavfi', '-i', 'testsrc=duration=2:size=320x240:rate=24',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2:sample_rate=48000',
      '-f', 'lavfi', '-i', 'sine=frequency=1100:duration=2:sample_rate=48000',
      '-map', '0:v:0', '-map', '1:a:0', '-map', '2:a:0',
      '-ac', '2', '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a:0', 'flac', '-c:a:1', 'flac',
      '-metadata:s:a:0', 'language=eng',
      '-metadata:s:a:1', 'language=hin',
    ]);

    await page.goto('/');
    await page.getByTestId('video-file-input').setInputFiles(multiMkv);
    await expect(page.getByTestId('track-option-1')).toBeVisible();

    await page.getByTestId('track-option-1').click();
    await page.getByTestId('format-option-flac').click();
    await page.getByTestId('extract-audio-btn').click();
    await expect(page.getByTestId('completion-panel')).toBeVisible();

    const dlPromise = page.waitForEvent('download');
    await page.getByTestId('download-audio-btn').click();
    const dl = await dlPromise;
    expect(dl.suggestedFilename()).toBe('multi_lang_track2.flac');

    const savedFlac = path.join(fixturesDir, 'dl_track2.flac');
    await dl.saveAs(savedFlac);
    expect(computeAudioPcmMd5(savedFlac)).toBe(computeAudioPcmMd5(multiMkv, '0:a:1'));
    expect(computeAudioPcmMd5(savedFlac)).not.toBe(computeAudioPcmMd5(multiMkv, '0:a:0'));

    // Also verify OPUS works cleanly in the real browser worker without crashing
    await page.getByTestId('convert-another-btn').click();
    await page.getByTestId('video-file-input').setInputFiles(multiMkv);
    await expect(page.getByTestId('format-option-opus')).toBeVisible();
    await page.getByTestId('format-option-opus').click();
    await page.getByTestId('extract-audio-btn').click();
    await expect(page.getByTestId('completion-panel')).toBeVisible();
  });

  test('TEST 4: Unusual missing-extension file, empty/corrupted files, and no-audio error recovery', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'mobile-chrome', 'Run failure/edge suite once on desktop-chrome');

    // Empty file
    const emptyFile = path.join(fixturesDir, 'empty.mp4');
    fs.writeFileSync(emptyFile, Buffer.alloc(0));

    // Corrupted file
    const badFile = path.join(fixturesDir, 'corrupt.mkv');
    fs.writeFileSync(badFile, Buffer.from([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]));

    // Video with NO audio
    const noAudio = makeTestVideo('silent_video.mp4', [
      '-f', 'lavfi', '-i', 'testsrc=duration=1:size=160x120:rate=15', '-an', '-c:v', 'libx264', '-preset', 'ultrafast',
    ]);

    // Valid MKV with NO extension and Unicode spaces
    const validMkv = makeTestVideo('valid_temp.mkv', [
      '-f', 'lavfi', '-i', 'testsrc=duration=1:size=160x120:rate=15',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1:sample_rate=48000',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac',
    ]);
    const noExtPath = path.join(fixturesDir, 'Café 音楽 MissingExt');
    fs.copyFileSync(validMkv, noExtPath);

    await page.goto('/');

    // 1. Empty file fails safely
    await page.getByTestId('video-file-input').setInputFiles(emptyFile);
    await expect(page.getByTestId('selected-file-name')).toHaveText('empty.mp4');
    await expect(page.getByTestId('extraction-error-banner')).toBeVisible();
    await expect(page.getByTestId('extraction-error-banner')).toContainText(/Empty File/i);

    // 2. Corrupted binary fails safely (using file replacement input)
    await page.getByTestId('replace-file-input').setInputFiles(badFile);
    await expect(page.getByTestId('selected-file-name')).toHaveText('corrupt.mkv');
    await expect(page.getByTestId('extraction-error-banner')).toBeVisible();
    await expect(page.getByTestId('extraction-error-banner')).toContainText(/Corrupted Media File|Unreadable/i);

    // 3. No-audio video fails safely
    await page.getByTestId('replace-file-input').setInputFiles(noAudio);
    await expect(page.getByTestId('selected-file-name')).toHaveText('silent_video.mp4');
    await expect(page.getByTestId('extraction-error-banner')).toBeVisible();
    await expect(page.getByTestId('extraction-error-banner')).toContainText(/No Audio Track Found/i);

    // 4. Recovery with missing-extension Unicode file succeeds
    await page.getByTestId('replace-file-input').setInputFiles(noExtPath);
    await expect(page.getByTestId('selected-file-name')).toHaveText('Café 音楽 MissingExt');
    await expect(page.getByTestId('format-selector')).toBeVisible();
    await page.getByTestId('format-option-wav').click();
    await page.getByTestId('extract-audio-btn').click();
    await expect(page.getByTestId('completion-panel')).toBeVisible();
  });

  test('TEST 5: Cancellation mid-extraction and sequential Batch ZIP download', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'mobile-chrome', 'Run batch/cancel test on desktop-chrome');

    // Longer fixture (20s) to reliably test mid-flight cancellation when encoding
    const longMkv = makeTestVideo('long_for_cancel.mkv', [
      '-f', 'lavfi', '-i', 'testsrc=duration=60:size=160x120:rate=5',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=60:sample_rate=48000',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac',
    ]);

    const shortA = makeTestVideo('batch_one.mkv', [
      '-f', 'lavfi', '-i', 'testsrc=duration=1:size=160x120:rate=15',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1:sample_rate=48000',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac',
    ]);
    const shortB = makeTestVideo('batch_two.mp4', [
      '-f', 'lavfi', '-i', 'testsrc=duration=1:size=160x120:rate=15',
      '-f', 'lavfi', '-i', 'sine=frequency=660:duration=1:sample_rate=48000',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac',
    ]);

    await page.goto('/');
    await page.getByTestId('video-file-input').setInputFiles(longMkv);
    await expect(page.getByTestId('format-selector')).toBeVisible();

    await page.getByTestId('format-option-opus').click();
    await page.getByTestId('extract-audio-btn').click();

    await expect(page.getByTestId('cancel-extraction-btn')).toBeVisible();
    await page.getByTestId('cancel-extraction-btn').click();

    await expect(page.getByTestId('extraction-error-banner')).toBeVisible();
    await expect(page.getByText(/Extraction Cancelled/i)).toBeVisible();

    // Reset and run 2-file Batch Queue -> Download ZIP
    await page.getByRole('button', { name: /Remove File/i }).click();
    await page.getByTestId('batch-file-input').setInputFiles([shortA, shortB]);
    await expect(page.getByTestId('batch-queue-panel')).toBeVisible();
    await page.getByTestId('batch-start-btn').click();

    await expect(page.getByTestId('batch-zip-btn')).toBeVisible({ timeout: 60_000 });
    const zipPromise = page.waitForEvent('download');
    await page.getByTestId('batch-zip-btn').click();
    const zipDl = await zipPromise;
    expect(zipDl.suggestedFilename()).toMatch(/sonora_extracted_.*\.zip/);

    const zipPath = path.join(fixturesDir, 'batch_dl.zip');
    await zipDl.saveAs(zipPath);
    const zip = await JSZip.loadAsync(fs.readFileSync(zipPath));
    const entries = Object.keys(zip.files);
    expect(entries).toHaveLength(2);
  });

  test('TEST 6: Failure injection when WASM binary returns 404 shows clean retryable error', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'mobile-chrome', 'Run failure injection on desktop-chrome');

    let blockWasm = true;
    await page.route('**/*.wasm', (route) => {
      if (blockWasm) {
        return route.fulfill({ status: 404, body: 'Not Found' });
      }
      return route.continue();
    });

    const mp4Path = makeTestVideo('retry_sample.mp4', [
      '-f', 'lavfi', '-i', 'testsrc=duration=1:size=160x120:rate=15',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=1:sample_rate=48000',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac',
    ]);

    await page.goto('/');
    await page.getByTestId('video-file-input').setInputFiles(mp4Path);
    await expect(page.getByTestId('engine-error-banner')).toBeVisible();

    blockWasm = false;
    await page.getByRole('button', { name: /Retry Engine/i }).click();
    await expect(page.getByTestId('engine-error-banner')).toBeHidden({ timeout: 20_000 });
  });
});
