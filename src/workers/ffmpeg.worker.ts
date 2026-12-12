/// <reference lib="webworker" />

import type { EngineCapabilities, EngineThreadMode } from '../types/media';
import type {
  AnalyzeJobPayload,
  DecodePreviewPayload,
  ExtractJobPayload,
  InitWorkerPayload,
  RawProbeOutput,
  WorkerRequest,
  WorkerResponse,
} from './workerProtocol';

interface FFmpegFSNode {
  size: number;
  contents: Blob;
  mode: number;
}

interface FFmpegStream {
  node: FFmpegFSNode;
}

interface FFmpegFS {
  filesystems: {
    WORKERFS: {
      reader: FileReaderSync | null;
      stream_ops: {
        read: (
          stream: FFmpegStream,
          buffer: Uint8Array,
          offset: number,
          length: number,
          position: number,
        ) => number;
      };
    };
    [key: string]: unknown;
  };
  mkdir: (path: string) => void;
  rmdir: (path: string) => void;
  unlink: (path: string) => void;
  stat: (path: string) => { size: number; mode: number };
  mount: (fs: unknown, options: { blobs?: { name: string; data: Blob }[] }, mountPoint: string) => void;
  unmount: (mountPoint: string) => void;
  writeFile: (path: string, data: Uint8Array | string) => void;
  readFile: (path: string, opts?: { encoding?: 'utf8' | 'binary' }) => Uint8Array | string;
}

interface FFmpegCoreInstance {
  ret: number;
  exec: (...args: string[]) => number;
  ffprobe: (...args: string[]) => number;
  reset: () => void;
  setLogger: (cb: (event: { type: string; message: string }) => void) => void;
  setProgress: (cb: (event: { progress: number; time: number }) => void) => void;
  FS: FFmpegFS;
}

type CoreFactory = (opts: { mainScriptUrlOrBlob: string }) => Promise<FFmpegCoreInstance>;

const READ_AHEAD_CHUNK_BYTES = 4 * 1024 * 1024; // 4 MB sequential read-ahead cache

interface ReadAheadEntry {
  start: number;
  end: number;
  data: Uint8Array;
}

let core: FFmpegCoreInstance | null = null;
let capabilities: EngineCapabilities | null = null;
let readAheadInstalled = false;
let readAheadEnabled = true;
const readAheadCache = new WeakMap<object, ReadAheadEntry>();
let activeJobId: string | undefined;
let jobLogs: string[] = [];
let activeProgressStartMs = 0;
let activeExpectedDurationUs = 0;

function post(msg: WorkerResponse, transfer: Transferable[] = []): void {
  self.postMessage(msg, transfer);
}

function safeDeleteFile(path: string): void {
  if (!core) return;
  try {
    core.FS.unlink(path);
  } catch {
    // ignore missing temp files
  }
}

function safeCleanupMount(mountDir: string): void {
  if (!core) return;
  try {
    core.FS.unmount(mountDir);
  } catch {
    // ignore if not mounted
  }
  try {
    core.FS.rmdir(mountDir);
  } catch {
    // ignore if already removed
  }
}

function installWorkerFsReadAhead(instance: FFmpegCoreInstance): void {
  if (readAheadInstalled) return;
  const workerFs = instance.FS.filesystems.WORKERFS;
  if (!workerFs || !workerFs.stream_ops || typeof workerFs.stream_ops.read !== 'function') {
    return;
  }

  const originalRead = workerFs.stream_ops.read;
  workerFs.stream_ops.read = (
    stream: FFmpegStream,
    buffer: Uint8Array,
    offset: number,
    length: number,
    position: number,
  ): number => {
    if (!readAheadEnabled || length <= 0 || length > READ_AHEAD_CHUNK_BYTES) {
      return originalRead(stream, buffer, offset, length, position);
    }

    const node = stream.node;
    if (!node || !(node.contents instanceof Blob)) {
      return originalRead(stream, buffer, offset, length, position);
    }

    const size = node.size;
    if (position >= size) {
      return 0;
    }

    const toRead = Math.min(length, size - position);
    const cached = readAheadCache.get(node);
    if (cached && position >= cached.start && position + toRead <= cached.end) {
      const sliceOffset = position - cached.start;
      buffer.set(cached.data.subarray(sliceOffset, sliceOffset + toRead), offset);
      return toRead;
    }

    if (!workerFs.reader) {
      workerFs.reader = new FileReaderSync();
    }
    const fetchEnd = Math.min(size, position + READ_AHEAD_CHUNK_BYTES);
    const chunk = node.contents.slice(position, fetchEnd);
    const ab = workerFs.reader.readAsArrayBuffer(chunk);
    const chunkBytes = new Uint8Array(ab);
    readAheadCache.set(node, {
      start: position,
      end: position + chunkBytes.byteLength,
      data: chunkBytes,
    });

    const available = Math.min(toRead, chunkBytes.byteLength);
    buffer.set(chunkBytes.subarray(0, available), offset);
    return available;
  };

  readAheadInstalled = true;
}

function captureCommandLogs(fn: () => void): string[] {
  if (!core) return [];
  const captured: string[] = [];
  core.setLogger(({ message }) => {
    captured.push(message);
  });
  try {
    fn();
  } finally {
    core.reset();
    attachJobLogger();
  }
  return captured;
}

function attachJobLogger(): void {
  if (!core) return;
  core.setLogger(({ type, message }) => {
    if (jobLogs.length < 250) {
      jobLogs.push(message);
    } else {
      jobLogs.shift();
      jobLogs.push(message);
    }
    post({ type: 'LOG', jobId: activeJobId, level: type, message });
  });
}

function parseCodecTableNames(lines: string[], entryPattern: RegExp): string[] {
  const names = new Set<string>();
  let pastHeader = false;
  for (const line of lines) {
    if (/^\s*-{2,}\s*$/.test(line)) {
      pastHeader = true;
      continue;
    }
    if (!pastHeader) continue;
    const match = line.match(entryPattern);
    if (match && match[1]) {
      names.add(match[1]);
    }
  }
  return Array.from(names);
}

function probeEngineCapabilities(
  instance: FFmpegCoreInstance,
  threadMode: EngineThreadMode,
  crossOriginIsolated: boolean,
  loadedAtMs: number,
): EngineCapabilities {
  const versionLines = captureCommandLogs(() => {
    instance.exec('-version');
  });
  const versionMatch = versionLines[0]?.match(/ffmpeg version\s+([^\s]+)/i);
  const ffmpegVersion = versionMatch ? versionMatch[1] : 'unknown';
  const simdEnabled = versionLines.some((line) => line.includes('-msimd128'));

  const encoderLines = captureCommandLogs(() => {
    instance.exec('-encoders');
  });
  const encoders = parseCodecTableNames(encoderLines, /^\s*A[.A-Z]{5}\s+([^\s]+)/);

  const decoderLines = captureCommandLogs(() => {
    instance.exec('-decoders');
  });
  const decoders = parseCodecTableNames(decoderLines, /^\s*[VA][.A-Z]{5}\s+([^\s]+)/);

  const demuxerLines = captureCommandLogs(() => {
    instance.exec('-demuxers');
  });
  const demuxers = parseCodecTableNames(demuxerLines, /^\s{1,2}[DE]{1,2}\s+([^\s,]+(?:,[^\s]+)*)/);

  const muxerLines = captureCommandLogs(() => {
    instance.exec('-muxers');
  });
  const muxers = parseCodecTableNames(muxerLines, /^\s{1,2}[DE]{1,2}\s+([^\s,]+(?:,[^\s]+)*)/);

  return {
    ffmpegVersion,
    threadMode,
    crossOriginIsolated,
    simdEnabled,
    encoders,
    decoders,
    demuxers: demuxers.flatMap((d) => d.split(',')),
    muxers: muxers.flatMap((m) => m.split(',')),
    loadedAtMs,
  };
}

async function handleInit(id: string, payload: InitWorkerPayload): Promise<void> {
  const start = performance.now();
  readAheadEnabled = payload.useReadAheadCache !== false;

  if (payload.inlineCoreCode && payload.inlineWasmBuffer) {
    const coreBlobUrl = URL.createObjectURL(
      new Blob([payload.inlineCoreCode], { type: 'text/javascript' }),
    );
    try {
      importScripts(coreBlobUrl);
    } finally {
      URL.revokeObjectURL(coreBlobUrl);
    }
    const createFFmpegCore = (self as unknown as { createFFmpegCore?: CoreFactory })
      .createFFmpegCore;
    if (typeof createFFmpegCore !== 'function') {
      throw new Error('Failed to load createFFmpegCore factory in file:// offline worker.');
    }
    core = await createFFmpegCore({
      wasmBinary: new Uint8Array(payload.inlineWasmBuffer),
    } as unknown as { mainScriptUrlOrBlob: string });
  } else {
    const mod = (await import(/* @vite-ignore */ payload.coreURL)) as { default?: CoreFactory };
    const createFFmpegCore = mod.default;
    if (typeof createFFmpegCore !== 'function') {
      throw new Error('Failed to load createFFmpegCore factory from bundled core script.');
    }

    const locatePayload = btoa(
      JSON.stringify({
        wasmURL: payload.wasmURL,
        workerURL: payload.workerURL ?? payload.coreURL.replace(/\.js$/i, '.worker.js'),
      }),
    );

    core = await createFFmpegCore({
      mainScriptUrlOrBlob: `${payload.coreURL}#${locatePayload}`,
    });
  }

  installWorkerFsReadAhead(core);
  attachJobLogger();

  core.setProgress(({ progress, time }) => {
    if (!activeJobId) return;
    let computedProgress = Number.isFinite(progress) ? progress : 0;
    if (activeExpectedDurationUs > 0 && time > 0) {
      computedProgress = Math.min(0.99, Math.max(0, time / activeExpectedDurationUs));
    } else if (computedProgress < 0 || computedProgress > 1) {
      computedProgress = 0;
    }
    post({
      type: 'PROGRESS',
      event: {
        jobId: activeJobId,
        progress: computedProgress,
        timeUs: Math.max(0, time || 0),
        elapsedMs: performance.now() - activeProgressStartMs,
      },
    });
  });

  capabilities = payload.cachedCapabilities
    ? {
        ...payload.cachedCapabilities,
        threadMode: payload.threadMode,
        crossOriginIsolated: payload.crossOriginIsolated,
        loadedAtMs: performance.now() - start,
      }
    : probeEngineCapabilities(
        core,
        payload.threadMode,
        payload.crossOriginIsolated,
        performance.now() - start,
      );

  post({ id, type: 'READY', capabilities });
}

function runFfprobeJson(inputPath: string, probeFilePath: string): RawProbeOutput | null {
  if (!core) throw new Error('FFmpeg core is not initialized.');
  safeDeleteFile(probeFilePath);
  try {
    core.ffprobe(
      '-v',
      'error',
      '-print_format',
      'json',
      '-show_format',
      '-show_streams',
      '-show_chapters',
      inputPath,
      '-o',
      probeFilePath,
    );
  } finally {
    core.reset();
  }

  try {
    const rawText = core.FS.readFile(probeFilePath, { encoding: 'utf8' });
    if (typeof rawText !== 'string' || !rawText.trim()) {
      return null;
    }
    const parsed = JSON.parse(rawText) as RawProbeOutput;
    if (!parsed || (!parsed.streams && !parsed.format)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  } finally {
    safeDeleteFile(probeFilePath);
  }
}

function handleAnalyze(id: string, payload: AnalyzeJobPayload): void {
  if (!core) throw new Error('FFmpeg engine is not loaded.');
  const mountDir = `/work_${payload.jobId}`;
  const inputPath = `${mountDir}/${payload.mountFileName}`;
  const probePath = `/probe_${payload.jobId}.json`;

  activeJobId = payload.jobId;
  jobLogs = [];

  try {
    const mountStart = performance.now();
    core.FS.mkdir(mountDir);
    core.FS.mount(
      core.FS.filesystems.WORKERFS,
      { blobs: [{ name: payload.mountFileName, data: payload.file }] },
      mountDir,
    );
    const mountMs = performance.now() - mountStart;

    const analyzeStart = performance.now();
    const probe = runFfprobeJson(inputPath, probePath);
    const analysisMs = performance.now() - analyzeStart;

    if (!probe || !Array.isArray(probe.streams)) {
      const errorDetails = jobLogs.slice(-8).join(' | ');
      throw new Error(
        errorDetails
          ? `Unable to inspect media container: ${errorDetails}`
          : 'Unable to parse container or stream metadata from this file.',
      );
    }

    post({
      id,
      type: 'ANALYZE_DONE',
      result: {
        probe,
        analysisMs,
        mountMs,
        logsTail: jobLogs.slice(-15),
      },
    });
  } finally {
    activeJobId = undefined;
    safeDeleteFile(probePath);
    safeCleanupMount(mountDir);
  }
}

function verifyOutputDecodability(
  outputPath: string,
  codecName: string,
  durationSec: number | null,
): { verified: boolean; notes: string[] } {
  if (!core || !capabilities) {
    return { verified: false, notes: ['FFmpeg core unavailable for decode check.'] };
  }
  if (!capabilities.decoders.includes(codecName)) {
    return {
      verified: false,
      notes: [`No decoder compiled for '${codecName}' in this WASM build; verified container & stream headers via FFprobe.`],
    };
  }

  const notes: string[] = [];
  const runDecodeSlice = (sliceArgs: string[]): number => {
    if (!core) return -1;
    try {
      return core.exec(...sliceArgs);
    } finally {
      core.reset();
    }
  };

  if (!durationSec || durationSec <= 90) {
    const ret = runDecodeSlice(['-v', 'error', '-i', outputPath, '-f', 'null', '-']);
    if (ret !== 0) {
      throw new Error(`Output audio failed full decode verification (exit code ${ret}).`);
    }
    notes.push('Full stream decode check passed with zero decoder errors.');
    return { verified: true, notes };
  }

  const headRet = runDecodeSlice(['-v', 'error', '-t', '20', '-i', outputPath, '-f', 'null', '-']);
  if (headRet !== 0) {
    throw new Error(`Output audio failed opening segment decode check (exit code ${headRet}).`);
  }
  const tailRet = runDecodeSlice(['-v', 'error', '-sseof', '-10', '-i', outputPath, '-f', 'null', '-']);
  if (tailRet !== 0) {
    throw new Error(`Output audio failed closing segment decode check (exit code ${tailRet}).`);
  }
  notes.push('Head (20s) and tail (10s) decode verification passed with zero decoder errors.');
  return { verified: true, notes };
}

function handleExtract(id: string, payload: ExtractJobPayload): void {
  if (!core) throw new Error('FFmpeg engine is not loaded.');
  const totalStart = performance.now();

  if (typeof payload.useReadAheadCache === 'boolean') {
    readAheadEnabled = payload.useReadAheadCache;
  }

  const mountDir = `/work_${payload.jobId}`;
  const inputPath = `${mountDir}/${payload.mountFileName}`;
  const outputPath = `/out_${payload.jobId}_${payload.outputFileName}`;
  const outProbePath = `/out_probe_${payload.jobId}.json`;

  activeJobId = payload.jobId;
  jobLogs = [];
  activeProgressStartMs = performance.now();
  activeExpectedDurationUs =
    payload.expectedDurationSec && payload.expectedDurationSec > 0
      ? payload.expectedDurationSec * 1_000_000
      : 0;

  try {
    const mountStart = performance.now();
    core.FS.mkdir(mountDir);
    core.FS.mount(
      core.FS.filesystems.WORKERFS,
      { blobs: [{ name: payload.mountFileName, data: payload.file }] },
      mountDir,
    );
    const mountMs = performance.now() - mountStart;

    const resolvedArgs = payload.ffmpegArgs.map((arg) => {
      if (arg === '__INPUT__') return inputPath;
      if (arg === '__OUTPUT__') return outputPath;
      return arg;
    });

    const extractStart = performance.now();
    let exitCode = -1;
    try {
      exitCode = core.exec(...resolvedArgs);
    } finally {
      core.reset();
    }
    const extractMs = performance.now() - extractStart;

    if (exitCode !== 0) {
      const tail = jobLogs.slice(-10).join(' | ');
      throw new Error(
        tail
          ? `FFmpeg extraction exited with code ${exitCode}: ${tail}`
          : `FFmpeg extraction failed with exit code ${exitCode}.`,
      );
    }

    let outputSizeBytes = 0;
    try {
      outputSizeBytes = core.FS.stat(outputPath).size;
    } catch {
      throw new Error('FFmpeg completed without producing an output file.');
    }

    if (outputSizeBytes <= 0) {
      throw new Error('Generated audio output file is empty (0 bytes).');
    }

    const validateStart = performance.now();
    const probe = runFfprobeJson(outputPath, outProbePath);
    if (!probe || !Array.isArray(probe.streams)) {
      throw new Error('Output validation failed: FFprobe could not inspect the generated audio file.');
    }

    const audioStream = probe.streams.find((s) => s.codec_type === 'audio');
    if (!audioStream) {
      throw new Error('Output validation failed: no audio stream found in the generated file.');
    }

    const outDuration =
      Number.parseFloat(audioStream.duration ?? probe.format?.duration ?? '') || null;
    const decodeCheck = verifyOutputDecodability(
      outputPath,
      audioStream.codec_name ?? '',
      outDuration,
    );
    const validateMs = performance.now() - validateStart;

    const readStart = performance.now();
    const outputData = core.FS.readFile(outputPath, { encoding: 'binary' });
    if (!(outputData instanceof Uint8Array) || outputData.byteLength === 0) {
      throw new Error('Failed to read generated audio bytes from WebAssembly filesystem.');
    }
    // Create a tightly bounded standalone ArrayBuffer for zero-copy transfer
    const exactBuffer =
      outputData.byteOffset === 0 && outputData.byteLength === outputData.buffer.byteLength
        ? (outputData.buffer as ArrayBuffer)
        : outputData.slice().buffer;
    const readMs = performance.now() - readStart;
    const totalMs = performance.now() - totalStart;

    post(
      {
        id,
        type: 'EXTRACT_DONE',
        result: {
          outputBuffer: exactBuffer,
          outputSizeBytes: exactBuffer.byteLength,
          probe,
          decodableVerified: decodeCheck.verified,
          decodeCheckNotes: decodeCheck.notes,
          timings: {
            mountMs,
            extractMs,
            validateMs,
            readMs,
            totalMs,
          },
          logsTail: jobLogs.slice(-15),
        },
      },
      [exactBuffer],
    );
  } finally {
    activeJobId = undefined;
    activeExpectedDurationUs = 0;
    safeDeleteFile(outProbePath);
    safeDeleteFile(outputPath);
    safeCleanupMount(mountDir);
  }
}

function handleDecodePreview(id: string, payload: DecodePreviewPayload): void {
  if (!core) throw new Error('FFmpeg engine is not loaded.');
  const ext = payload.inputExtension.replace(/[^a-z0-9]/gi, '') || 'audio';
  const inPath = `/prev_in_${payload.jobId}.${ext}`;
  const outPath = `/prev_out_${payload.jobId}.wav`;

  try {
    core.FS.writeFile(inPath, new Uint8Array(payload.inputBytes));
    let ret = -1;
    try {
      ret = core.exec('-v', 'error', '-i', inPath, '-vn', '-c:a', 'pcm_s16le', '-ac', '2', '-f', 'wav', outPath);
    } finally {
      core.reset();
    }
    if (ret !== 0) {
      throw new Error(`Preview WAV decode failed with code ${ret}`);
    }
    const wavBytes = core.FS.readFile(outPath, { encoding: 'binary' });
    if (!(wavBytes instanceof Uint8Array) || wavBytes.byteLength === 0) {
      throw new Error('Preview WAV output was empty.');
    }
    const wavBuffer =
      wavBytes.byteOffset === 0 && wavBytes.byteLength === wavBytes.buffer.byteLength
        ? (wavBytes.buffer as ArrayBuffer)
        : wavBytes.slice().buffer;
    post({ id, type: 'PREVIEW_DONE', wavBuffer }, [wavBuffer]);
  } finally {
    safeDeleteFile(inPath);
    safeDeleteFile(outPath);
  }
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const message = event.data;
  try {
    switch (message.type) {
      case 'INIT':
        await handleInit(message.id, message.payload);
        break;
      case 'ANALYZE':
        handleAnalyze(message.id, message.payload);
        break;
      case 'EXTRACT':
        handleExtract(message.id, message.payload);
        break;
      case 'DECODE_PREVIEW':
        handleDecodePreview(message.id, message.payload);
        break;
    }
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : String(err);
    post({
      id: message.id,
      type: 'ERROR',
      error: errorMessage,
      details: jobLogs.slice(-10).join('\n'),
    });
  }
};
