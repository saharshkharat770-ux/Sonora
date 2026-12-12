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

const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sonora-perf-'));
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

function buildSizedVideo(targetMB) {
  const segmentPath = path.join(workDir, 'perf_segment_10mb.mp4');
  if (!fs.existsSync(segmentPath)) {
    // 2s high-motion noise/testsrc encoded with high bitrate so segment is ~8-10 MB of real H.264 + AAC
    runFfmpegNative([
      '-f', 'lavfi', '-i', 'mandelbrot=size=1280x720:rate=30',
      '-f', 'lavfi', '-i', 'sine=frequency=440:duration=2:sample_rate=48000',
      '-t', '2',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-b:v', '40M', '-minrate', '40M', '-maxrate', '40M', '-bufsize', '20M',
      '-c:a', 'aac', '-b:a', '192k',
      segmentPath,
    ]);
  }
  const segSize = fs.statSync(segmentPath).size;
  const repeatCount = Math.max(1, Math.round((targetMB * 1024 * 1024) / segSize));
  const outPath = path.join(workDir, `perf_${targetMB}MB.mp4`);
  if (repeatCount === 1) {
    fs.copyFileSync(segmentPath, outPath);
    return outPath;
  }
  const listPath = path.join(workDir, `concat_${targetMB}.txt`);
  const lines = Array.from({ length: repeatCount }, () => `file '${segmentPath.replace(/\\/g, '/')}'`).join('\n');
  fs.writeFileSync(listPath, lines);
  runFfmpegNative(['-f', 'concat', '-safe', '0', '-i', listPath, '-c', 'copy', outPath]);
  return outPath;
}

async function runSingleBrowserExtraction(page, filePath, formatId, qualityId) {
  await page.getByTestId('video-file-input').setInputFiles(filePath);
  await page.getByTestId('format-selector').waitFor({ state: 'visible', timeout: 60_000 });

  await page.getByTestId(`format-option-${formatId}`).click();
  if (formatId !== 'original' && qualityId) {
    await page.getByTestId(`quality-option-${qualityId}`).click();
  }

  const uiStart = performance.now();
  await page.getByTestId('extract-audio-btn').click();
  await page.getByTestId('completion-panel').waitFor({ state: 'visible', timeout: 300_000 });
  const uiRoundtripMs = performance.now() - uiStart;

  const metricsText = await page.getByTestId('measured-processing-metric').textContent();
  const outputSizeText = await page.getByTestId('output-file-size').textContent();

  const dlStart = performance.now();
  const dlPromise = page.waitForEvent('download');
  await page.getByTestId('download-audio-btn').click();
  const download = await dlPromise;
  const savedOut = path.join(workDir, `dl_${Date.now()}_${download.suggestedFilename()}`);
  await download.saveAs(savedOut);
  const downloadSaveMs = performance.now() - dlStart;

  const savedSizeBytes = fs.statSync(savedOut).size;
  const downloadThroughputMBps = (savedSizeBytes / (1024 * 1024)) / (downloadSaveMs / 1000);
  const dec = verifyDecodableNative(savedOut);
  const probe = runFfprobeNative(savedOut);
  fs.unlinkSync(savedOut);

  await page.getByTestId('convert-another-btn').click();
  await page.getByTestId('upload-dropzone').waitFor({ state: 'visible' });

  return {
    uiRoundtripMs: Number(uiRoundtripMs.toFixed(1)),
    metricsText: metricsText?.trim(),
    outputSizeText: outputSizeText?.trim(),
    savedSizeBytes,
    downloadSaveMs: Number(downloadSaveMs.toFixed(1)),
    downloadThroughputMBps: Number(downloadThroughputMBps.toFixed(2)),
    decodable: dec.ok,
    outputDurationSec: Number.parseFloat(probe.format?.duration || '0'),
  };
}

async function main() {
  const port = 4178;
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
      args: ['--enable-precise-memory-info'],
    });
    const context = await browser.newContext({ acceptDownloads: true });
    const page = await context.newPage();

    const cdp = await context.newCDPSession(page);
    await cdp.send('Performance.enable');

    const navStart = performance.now();
    await page.goto(serverUrl, { waitUntil: 'networkidle' });
    const homepageLoadMs = Number((performance.now() - navStart).toFixed(1));

    const sizeTargetsMB = [10, 50, 100, 250, 500, 1024];
    const streamCopyBenchmarks = [];
    const mp3Benchmarks = [];

    for (const mb of sizeTargetsMB) {
      const videoPath = buildSizedVideo(mb);
      const actualBytes = fs.statSync(videoPath).size;
      const actualMB = actualBytes / (1024 * 1024);

      try {
        const res = await runSingleBrowserExtraction(page, videoPath, 'original', 'copy');
        const cdpMetrics = await cdp.send('Performance.getMetrics');
        const heapBytes = cdpMetrics.metrics.find((m) => m.name === 'JSHeapUsedSize')?.value ?? 0;

        const inputThroughputMBps = actualMB / (res.uiRoundtripMs / 1000);
        streamCopyBenchmarks.push({
          targetCategoryMB: mb,
          actualInputMB: Number(actualMB.toFixed(2)),
          status: res.decodable ? 'PASS' : 'FAIL',
          ...res,
          endToEndInputThroughputMBps: Number(inputThroughputMBps.toFixed(2)),
          jsHeapUsedMB: Number((heapBytes / (1024 * 1024)).toFixed(2)),
        });
        console.log(
          `[PERF][Copy][${mb}MB -> ${actualMB.toFixed(1)}MB] uiRoundtrip=${res.uiRoundtripMs}ms (${inputThroughputMBps.toFixed(1)} MB/s e2e), metric="${res.metricsText}", dl=${res.downloadSaveMs}ms (${res.downloadThroughputMBps} MB/s)`,
        );
      } catch (err) {
        streamCopyBenchmarks.push({
          targetCategoryMB: mb,
          actualInputMB: Number(actualMB.toFixed(2)),
          status: 'FAIL',
          error: err instanceof Error ? err.message : String(err),
        });
        console.log(`[PERF][Copy][${mb}MB] FAILED: ${err}`);
      }

      if (mb <= 100) {
        try {
          const mp3Res = await runSingleBrowserExtraction(page, videoPath, 'mp3', 'mp3-320');
          const cdpMetrics = await cdp.send('Performance.getMetrics');
          const heapBytes = cdpMetrics.metrics.find((m) => m.name === 'JSHeapUsedSize')?.value ?? 0;
          mp3Benchmarks.push({
            targetCategoryMB: mb,
            actualInputMB: Number(actualMB.toFixed(2)),
            status: mp3Res.decodable ? 'PASS' : 'FAIL',
            ...mp3Res,
            jsHeapUsedMB: Number((heapBytes / (1024 * 1024)).toFixed(2)),
          });
          console.log(
            `[PERF][MP3-320][${mb}MB] uiRoundtrip=${mp3Res.uiRoundtripMs}ms, metric="${mp3Res.metricsText}"`,
          );
        } catch (err) {
          mp3Benchmarks.push({
            targetCategoryMB: mb,
            actualInputMB: Number(actualMB.toFixed(2)),
            status: 'FAIL',
            error: err instanceof Error ? err.message : String(err),
          });
        }
      }

      fs.unlinkSync(videoPath);
    }

    // Attempt 2 GB stress benchmark carefully (records honest browser limit or measured result)
    let twoGbBenchmark;
    try {
      const twoGbPath = buildSizedVideo(2048);
      const actualBytes = fs.statSync(twoGbPath).size;
      const actualMB = actualBytes / (1024 * 1024);
      const res = await runSingleBrowserExtraction(page, twoGbPath, 'original', 'copy');
      twoGbBenchmark = {
        targetCategoryMB: 2048,
        actualInputMB: Number(actualMB.toFixed(2)),
        status: res.decodable ? 'PASS' : 'FAIL',
        ...res,
        endToEndInputThroughputMBps: Number((actualMB / (res.uiRoundtripMs / 1000)).toFixed(2)),
      };
      console.log(
        `[PERF][Copy][2GB -> ${actualMB.toFixed(1)}MB] uiRoundtrip=${res.uiRoundtripMs}ms (${twoGbBenchmark.endToEndInputThroughputMBps} MB/s e2e)`,
      );
      fs.unlinkSync(twoGbPath);
    } catch (err) {
      twoGbBenchmark = {
        targetCategoryMB: 2048,
        status: 'BLOCKED',
        error: err instanceof Error ? err.message : String(err),
      };
      console.log(`[PERF][Copy][2GB] BLOCKED/LIMIT: ${twoGbBenchmark.error}`);
    }

    // Large output download throughput test (~75 MB uncompressed WAV output to measure real ~100 MB/s local file write cleanly without tiny-file IPC skew)
    let largeDownloadBenchmark;
    try {
      const longAudioPath = path.join(workDir, 'large_wav_source.mp4');
      runFfmpegNative([
        '-f', 'lavfi', '-i', 'testsrc=duration=380:size=160x120:rate=5',
        '-f', 'lavfi', '-i', 'sine=frequency=440:duration=380:sample_rate=48000',
        '-ac', '2', '-c:v', 'libx264', '-preset', 'ultrafast', '-b:v', '50k',
        '-c:a', 'aac', '-b:a', '96k',
        longAudioPath,
      ]);
      const wavRes = await runSingleBrowserExtraction(page, longAudioPath, 'wav', 'wav-16');
      largeDownloadBenchmark = {
        format: 'wav (16-bit PCM)',
        outputSizeMB: Number((wavRes.savedSizeBytes / (1024 * 1024)).toFixed(2)),
        downloadSaveMs: wavRes.downloadSaveMs,
        downloadThroughputMBps: wavRes.downloadThroughputMBps,
        status: wavRes.decodable ? 'PASS' : 'FAIL',
      };
      console.log(
        `[PERF][Large Download WAV] output=${largeDownloadBenchmark.outputSizeMB} MB, write=${largeDownloadBenchmark.downloadSaveMs}ms (${largeDownloadBenchmark.downloadThroughputMBps} MB/s)`,
      );
      fs.unlinkSync(longAudioPath);
    } catch (err) {
      largeDownloadBenchmark = {
        status: 'FAIL',
        error: err instanceof Error ? err.message : String(err),
      };
    }

    const report = {
      generatedAt: new Date().toISOString(),
      hardware: getHardwareEnvironment(),
      browserVersion: browser.version(),
      ffmpegCore: '@ffmpeg/core@0.12.10 (single-thread WASM SIMD)',
      homepageLoadMs,
      targets: {
        audioProcessingTargetMBps: 150,
        downloadTargetMBps: 100,
      },
      streamCopyBenchmarks,
      mp3Benchmarks,
      twoGbBenchmark,
      largeDownloadBenchmark,
    };

    fs.writeFileSync(path.join(reportsDir, 'perf-suite.json'), JSON.stringify(report, null, 2));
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
