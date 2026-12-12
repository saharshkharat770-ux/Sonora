import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import {
  getHardwareEnvironment,
  runFfmpegNative,
  runFfprobeNative,
  verifyDecodableNative,
} from '../scripts/media-helpers.mjs';

const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sonora-stress-'));
const reportsDir = path.resolve('test-reports');
fs.mkdirSync(reportsDir, { recursive: true });

function waitForServer(url, timeoutMs = 30_000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const check = async () => {
      try {
        const res = await fetch(url);
        if (res.ok) return resolve();
      } catch {
        // retry
      }
      if (Date.now() - start > timeoutMs) {
        return reject(new Error(`Server did not respond within ${timeoutMs}ms`));
      }
      setTimeout(check, 250);
    };
    check();
  });
}

function makeDurationFixture(name, durationSec) {
  const base5s = path.join(workDir, 'base_5s.mkv');
  if (!fs.existsSync(base5s)) {
    runFfmpegNative([
      '-f', 'lavfi', '-i', 'testsrc=duration=5:size=160x120:rate=10',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=5:sample_rate=44100',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-b:v', '80k',
      '-c:a', 'aac', '-b:a', '64k',
      base5s,
    ]);
  }
  const out = path.join(workDir, name);
  if (durationSec <= 5) {
    runFfmpegNative([
      '-f', 'lavfi', '-i', `testsrc=duration=${durationSec}:size=160x120:rate=10`,
      '-f', 'lavfi', '-i', `sine=frequency=440:duration=${durationSec}:sample_rate=44100`,
      '-c:v', 'libx264', '-preset', 'ultrafast', '-b:v', '80k',
      '-c:a', 'aac', '-b:a', '64k',
      out,
    ]);
    return out;
  }
  const repeats = Math.round(durationSec / 5);
  const listPath = path.join(workDir, `list_${durationSec}.txt`);
  fs.writeFileSync(
    listPath,
    Array.from({ length: repeats }, () => `file '${base5s.replace(/\\/g, '/')}'`).join('\n'),
  );
  runFfmpegNative(['-f', 'concat', '-safe', '0', '-i', listPath, '-c', 'copy', out]);
  return out;
}

async function main() {
  const port = 4179;
  const serverUrl = `http://127.0.0.1:${port}`;
  const serverProc = spawn(
    'npx',
    ['vite', 'preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'],
    { stdio: 'ignore', shell: true },
  );

  let browser;
  try {
    await waitForServer(serverUrl);
    browser = await chromium.launch({
      channel: process.env.CI ? undefined : 'chrome',
      headless: true,
    });
    const context = await browser.newContext({ acceptDownloads: true });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send('Performance.enable');

    await page.goto(serverUrl, { waitUntil: 'networkidle' });

    // 1. Long Duration Tests (Section 14.3): 5s, 30s, 3min, 15min, 60min
    const durationTests = [];
    for (const sec of [5, 30, 180, 900, 3600]) {
      const f = makeDurationFixture(`dur_${sec}s.mkv`, sec);
      const t0 = performance.now();
      await page.getByTestId('video-file-input').setInputFiles(f);
      await page.getByTestId('format-selector').waitFor({ state: 'visible', timeout: 60_000 });
      await page.getByTestId('extract-audio-btn').click();
      await page.getByTestId('completion-panel').waitFor({ state: 'visible', timeout: 120_000 });

      const dlPromise = page.waitForEvent('download');
      await page.getByTestId('download-audio-btn').click();
      const dl = await dlPromise;
      const outPath = path.join(workDir, `out_dur_${sec}s_${dl.suggestedFilename()}`);
      await dl.saveAs(outPath);

      const probe = runFfprobeNative(outPath);
      const actualDur = Number.parseFloat(probe.format?.duration || '0');
      const dec = verifyDecodableNative(outPath);
      const elapsedMs = Number((performance.now() - t0).toFixed(1));
      const passed = dec.ok && Math.abs(actualDur - sec) < Math.max(2.0, sec * 0.02);

      durationTests.push({
        targetDurationSec: sec,
        actualDurationSec: Number(actualDur.toFixed(2)),
        decodable: dec.ok,
        elapsedMs,
        status: passed ? 'PASS' : 'FAIL',
      });
      console.log(`[STRESS][Duration ${sec}s] actual=${actualDur.toFixed(2)}s decodable=${dec.ok} elapsed=${elapsedMs}ms`);

      fs.unlinkSync(outPath);
      fs.unlinkSync(f);
      await page.getByTestId('convert-another-btn').click();
      await page.getByTestId('upload-dropzone').waitFor({ state: 'visible' });
    }

    // 2. Repeated Conversions Memory Leak Test (50 consecutive conversions!) (Section 14.16)
    const sampleMkv = makeDurationFixture('repeat_2s.mkv', 2);
    const sampleMp4 = makeDurationFixture('repeat_2s.mp4', 2);
    const formats = ['original', 'mp3', 'wav', 'flac'];
    const memorySamples = [];
    let repeatedFailures = 0;

    for (let i = 1; i <= 50; i++) {
      const srcFile = i % 2 === 0 ? sampleMkv : sampleMp4;
      const fmt = formats[i % formats.length];
      try {
        await page.getByTestId('video-file-input').setInputFiles(srcFile);
        await page.getByTestId('format-selector').waitFor({ state: 'visible', timeout: 30_000 });
        await page.getByTestId(`format-option-${fmt}`).click();
        await page.getByTestId('extract-audio-btn').click();
        await page.getByTestId('completion-panel').waitFor({ state: 'visible', timeout: 30_000 });
        await page.getByTestId('convert-another-btn').click();
        await page.getByTestId('upload-dropzone').waitFor({ state: 'visible' });
      } catch (err) {
        repeatedFailures += 1;
        console.error(`[STRESS][Repeat #${i}] FAILED:`, err);
        break;
      }

      if (i === 1 || i === 5 || i === 10 || i === 20 || i === 30 || i === 40 || i === 50) {
        const metrics = await cdp.send('Performance.getMetrics');
        const heapMB = Number(
          ((metrics.metrics.find((m) => m.name === 'JSHeapUsedSize')?.value ?? 0) / (1024 * 1024)).toFixed(2),
        );
        memorySamples.push({ iteration: i, jsHeapUsedMB: heapMB });
        console.log(`[STRESS][Repeat #${i}/50] JSHeapUsed=${heapMB} MB`);
      }
    }

    // 3. Batch Stress Test (10 files sequentially) (Section 14.17)
    const batchFiles = Array.from({ length: 10 }, (_, idx) => {
      const p = path.join(workDir, `batch_stress_${idx + 1}.mkv`);
      fs.copyFileSync(sampleMkv, p);
      return p;
    });
    const batchStart = performance.now();
    await page.getByTestId('batch-file-input').setInputFiles(batchFiles);
    await page.getByTestId('batch-queue-panel').waitFor({ state: 'visible' });
    await page.getByTestId('batch-start-btn').click();
    await page.getByText('Batch Queue (10/10 completed)').waitFor({ state: 'visible', timeout: 120_000 });
    await page.getByTestId('batch-zip-btn').waitFor({ state: 'visible', timeout: 10_000 });
    const batchElapsedMs = Number((performance.now() - batchStart).toFixed(1));
    const batchCompletedCount = await page.getByText('Batch Queue (10/10 completed)').count();
    console.log(`[STRESS][Batch 10 files] completed=${batchCompletedCount === 1} elapsed=${batchElapsedMs}ms`);

    const report = {
      generatedAt: new Date().toISOString(),
      hardware: getHardwareEnvironment(),
      browserVersion: browser.version(),
      durationTests,
      repeatedConversions: {
        targetIterations: 50,
        failures: repeatedFailures,
        memorySamples,
        status: repeatedFailures === 0 ? 'PASS' : 'FAIL',
      },
      batchStress10Files: {
        filesCount: 10,
        completedBannerMatch: batchCompletedCount === 1,
        elapsedMs: batchElapsedMs,
        status: batchCompletedCount === 1 ? 'PASS' : 'FAIL',
      },
    };

    fs.writeFileSync(path.join(reportsDir, 'stress-suite.json'), JSON.stringify(report, null, 2));

    if (
      durationTests.some((d) => d.status !== 'PASS') ||
      repeatedFailures > 0 ||
      batchCompletedCount !== 1
    ) {
      process.exit(1);
    }
  } finally {
    if (browser) await browser.close();
    serverProc.kill();
    fs.rmSync(workDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
