import { execFileSync, spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

export const FFMPEG_BIN = require('ffmpeg-static');
export const FFPROBE_BIN = require('ffprobe-static').path;

export function getHardwareEnvironment() {
  const cpus = os.cpus();
  return {
    osPlatform: os.platform(),
    osRelease: os.release(),
    arch: os.arch(),
    cpuModel: cpus[0]?.model?.trim() || 'Unknown CPU',
    logicalCores: cpus.length,
    totalRamGB: Number((os.totalmem() / 1024 ** 3).toFixed(2)),
    nodeVersion: process.version,
  };
}

export function runFfmpegNative(args) {
  const res = spawnSync(FFMPEG_BIN, ['-y', ...args], {
    stdio: ['ignore', 'pipe', 'pipe'],
    maxBuffer: 32 * 1024 * 1024,
  });
  if (res.status !== 0) {
    throw new Error(`ffmpeg-static failed (${res.status}): ${res.stderr?.toString('utf8').slice(-600)}`);
  }
  return res;
}

export function runFfprobeNative(filePath) {
  const stdout = execFileSync(
    FFPROBE_BIN,
    ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', filePath],
    { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
  );
  return JSON.parse(stdout);
}

export function computeAudioPcmMd5(filePath, streamIndex = '0:a:0', sampleFmt = 's16le') {
  const out = execFileSync(
    FFMPEG_BIN,
    ['-v', 'error', '-i', filePath, '-map', streamIndex, '-vn', '-f', sampleFmt, '-'],
    { maxBuffer: 128 * 1024 * 1024 },
  );
  return crypto.createHash('sha256').update(out).digest('hex');
}

export function computeStreamPacketMd5(filePath, streamIndex = '0:a:0') {
  const out = execFileSync(
    FFMPEG_BIN,
    ['-v', 'error', '-i', filePath, '-map', streamIndex, '-vn', '-c:a', 'copy', '-f', 'md5', '-'],
    { encoding: 'utf8' },
  );
  return out.trim();
}

export function detectAudioVolumeStats(filePath) {
  const res = spawnSync(
    FFMPEG_BIN,
    ['-v', 'info', '-i', filePath, '-af', 'volumedetect', '-f', 'null', '-'],
    { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 },
  );
  const stderr = res.stderr || '';
  const meanMatch = stderr.match(/mean_volume:\s*([-\d.]+)\s*dB/);
  const maxMatch = stderr.match(/max_volume:\s*([-\d.]+)\s*dB/);
  return {
    meanDb: meanMatch ? Number.parseFloat(meanMatch[1]) : null,
    maxDb: maxMatch ? Number.parseFloat(maxMatch[1]) : null,
  };
}

export function verifyDecodableNative(filePath) {
  const res = spawnSync(
    FFMPEG_BIN,
    ['-v', 'error', '-i', filePath, '-f', 'null', '-'],
    { encoding: 'utf8' },
  );
  return {
    ok: res.status === 0,
    stderr: res.stderr || '',
  };
}

let cachedCorePromise = null;
let coreExecCounter = 0;

export async function getWasmCore(forceRecycle = false) {
  if (forceRecycle || coreExecCounter >= 40) {
    cachedCorePromise = null;
    coreExecCounter = 0;
  }
  if (!cachedCorePromise) {
    cachedCorePromise = (async () => {
      const coreDir = path.dirname(require.resolve('@ffmpeg/core'));
      globalThis.self = { location: { href: 'http://localhost/ffmpeg-core.js' } };
      const createCore = require('@ffmpeg/core');
      return createCore({
        wasmBinary: fs.readFileSync(path.join(coreDir, 'ffmpeg-core.wasm')),
      });
    })();
  }
  return cachedCorePromise;
}

export function trackCoreExec() {
  coreExecCounter += 1;
}

export function runWasmProbeAndExtract(core, inputFilePath, outputFileName, ffmpegArgs) {
  const logs = [];
  core.setLogger(({ message }) => logs.push(message));
  const inputBytes = fs.readFileSync(inputFilePath);
  const virtualIn = `/in_${path.basename(inputFilePath).replace(/[^a-zA-Z0-9._-]/g, '_')}`;
  const virtualProbe = `/probe_${Date.now()}.json`;
  const virtualOut = `/out_${outputFileName}`;

  try {
    core.FS.writeFile(virtualIn, inputBytes);
    try {
      core.ffprobe(
        '-v',
        'error',
        '-print_format',
        'json',
        '-show_format',
        '-show_streams',
        virtualIn,
        '-o',
        virtualProbe,
      );
    } finally {
      core.reset();
    }

    let probeJson = null;
    try {
      const probeText = core.FS.readFile(virtualProbe, { encoding: 'utf8' });
      probeJson = JSON.parse(probeText);
    } catch {
      probeJson = null;
    }

    const args = ffmpegArgs.map((a) => {
      if (a === '__INPUT__') return virtualIn;
      if (a === '__OUTPUT__') return virtualOut;
      return a;
    });

    const t0 = performance.now();
    let ret = -1;
    try {
      ret = core.exec(...args);
      trackCoreExec();
    } finally {
      core.reset();
    }
    const elapsedMs = performance.now() - t0;

    let outBytes = null;
    if (ret === 0) {
      try {
        outBytes = core.FS.readFile(virtualOut, { encoding: 'binary' });
      } catch {
        outBytes = null;
      }
    }

    return {
      exitCode: ret,
      elapsedMs,
      probeJson,
      outBytes,
      logs: logs.slice(-20),
    };
  } finally {
    for (const p of [virtualIn, virtualProbe, virtualOut]) {
      try {
        core.FS.unlink(p);
      } catch {
        // ignore
      }
    }
  }
}
