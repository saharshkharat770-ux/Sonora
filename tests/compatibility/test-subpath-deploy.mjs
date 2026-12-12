import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright';
import { runFfmpegNative, runFfprobeNative, verifyDecodableNative } from '../scripts/media-helpers.mjs';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.wasm': 'application/wasm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.json': 'application/json; charset=utf-8',
};

const reportsDir = path.resolve('test-reports');
fs.mkdirSync(reportsDir, { recursive: true });

async function main() {
  const workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sonora-subpath-'));
  const distDir = path.resolve('dist');
  const subpathName = (process.env.SONORA_SUBPATH || 'sonora').replace(/^\/+|\/+$/g, '');
  const subpath = `/${subpathName}`;
  const skipRestore = process.argv.includes('--skip-restore');

  // Build explicitly with /<repo>/ base path just like GitHub Pages project sites
  execFileSync('npx', ['vite', 'build'], {
    env: { ...process.env, VITE_BASE_PATH: `${subpath}/` },
    stdio: 'inherit',
    shell: true,
  });

  const server = http.createServer((req, res) => {
    const reqUrl = new URL(req.url || '/', 'http://127.0.0.1');
    if (!reqUrl.pathname.startsWith(subpath)) {
      res.writeHead(404);
      res.end('Not found outside subpath');
      return;
    }
    let relPath = reqUrl.pathname.slice(subpath.length).replace(/^\/+/, '');
    if (!relPath || relPath.endsWith('/')) {
      relPath = `${relPath}index.html`;
    }
    const targetPath = path.resolve(distDir, relPath);
    if (!targetPath.startsWith(distDir) || !fs.existsSync(targetPath) || fs.statSync(targetPath).isDirectory()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const ext = path.extname(targetPath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(targetPath).pipe(res);
  });

  await new Promise((resolve) => server.listen(4180, '127.0.0.1', resolve));

  let browser;
  const failedRequests = [];
  const consoleErrors = [];
  try {
    const mkvPath = path.join(workDir, 'subpath_movie.mkv');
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

    page.on('response', (res) => {
      if (res.status() >= 400) {
        failedRequests.push(`${res.status()} ${res.url()}`);
      }
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.goto(`http://127.0.0.1:4180${subpath}/`, { waitUntil: 'networkidle' });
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
      subpathTested: `http://127.0.0.1:4180${subpath}/`,
      status:
        failedRequests.length === 0 &&
        consoleErrors.length === 0 &&
        dec.ok &&
        audio?.codec_name === 'mp3'
          ? 'PASS'
          : 'FAIL',
      failedRequests,
      consoleErrors,
      downloadedFileName: dl.suggestedFilename(),
      downloadedBytes: fs.statSync(saved).size,
      codec: audio?.codec_name,
      sampleRate: Number(audio?.sample_rate),
      decodable: dec.ok,
    };

    fs.writeFileSync(path.join(reportsDir, 'subpath-deploy.json'), JSON.stringify(result, null, 2));
    console.log('[SUBPATH DEPLOY TEST]', result);

    if (result.status !== 'PASS') {
      process.exit(1);
    }
  } finally {
    if (browser) await browser.close();
    server.close();
    fs.rmSync(workDir, { recursive: true, force: true });
    if (!skipRestore) {
      // Restore default ./ relative build for local portability
      execFileSync('npx', ['vite', 'build'], { stdio: 'ignore', shell: true });
    }
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
