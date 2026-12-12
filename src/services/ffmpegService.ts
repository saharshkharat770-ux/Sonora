import type { EngineCapabilities, EngineThreadMode } from '../types/media';
import type {
  AnalyzeJobPayload,
  DecodePreviewPayload,
  ExtractJobPayload,
  WorkerAnalyzeResult,
  WorkerExtractResult,
  WorkerProgressEvent,
  WorkerRequest,
  WorkerResponse,
} from '../workers/workerProtocol';

interface PendingRequest<T> {
  resolve: (value: T) => void;
  reject: (reason: Error) => void;
}

export interface ProgressListener {
  (event: WorkerProgressEvent): void;
}

export interface LogListener {
  (entry: { jobId?: string; level: string; message: string }): void;
}

interface SonoraFileBridgeWindow extends Window {
  __SONORA_FILE_WORKER_JS__?: string;
  __SONORA_FILE_CORE_JS__?: string;
  __SONORA_FILE_WASM_B64__?: string;
}

function resolvePublicAssetUrl(relativePath: string): string {
  const baseEnv = import.meta.env.BASE_URL || './';
  const baseUrl = new URL(baseEnv, window.location.href);
  const cleanRel = relativePath.replace(/^\/+/, '');
  return new URL(cleanRel, baseUrl).href;
}

function loadClassicScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[data-sonora-bridge="${src}"]`);
    if (existing) {
      resolve();
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.dataset.sonoraBridge = src;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load local asset script: ${src}`));
    document.head.appendChild(script);
  });
}

function decodeBase64ToArrayBuffer(b64: string): ArrayBuffer {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

class FFmpegService {
  private worker: Worker | null = null;
  private workerBlobUrl: string | null = null;
  private capabilities: EngineCapabilities | null = null;
  private cachedCapabilities: EngineCapabilities | null = null;
  private initPromise: Promise<EngineCapabilities> | null = null;
  private pending = new Map<string, PendingRequest<unknown>>();
  private progressListeners = new Set<ProgressListener>();
  private logListeners = new Set<LogListener>();
  private serialChain: Promise<void> = Promise.resolve();
  private activeJobAbortReason: string | null = null;
  private requestCounter = 0;
  private execCountInWorker = 0;
  private useReadAheadCache = true;
  /**
   * @ffmpeg/core@0.12.10 leaks an internal slot per ffmpeg.exec() invocation and traps at ~67 calls.
   * Proactively recycling the worker before 40 exec calls guarantees unlimited consecutive conversions.
   */
  private static readonly MAX_EXEC_BEFORE_RECYCLE = 40;

  getCapabilities(): EngineCapabilities | null {
    return this.capabilities;
  }

  isLoaded(): boolean {
    return this.capabilities !== null && this.worker !== null;
  }

  setReadAheadCacheEnabled(enabled: boolean): void {
    this.useReadAheadCache = enabled;
  }

  onProgress(listener: ProgressListener): () => void {
    this.progressListeners.add(listener);
    return () => this.progressListeners.delete(listener);
  }

  onLog(listener: LogListener): () => void {
    this.logListeners.add(listener);
    return () => this.logListeners.delete(listener);
  }

  private nextRequestId(prefix: string): string {
    this.requestCounter += 1;
    return `${prefix}_${Date.now()}_${this.requestCounter}`;
  }

  private rejectAllPending(message: string): void {
    for (const [, req] of this.pending) {
      req.reject(new Error(message));
    }
    this.pending.clear();
  }

  private async createWorkerForEnvironment(): Promise<Worker> {
    if (window.location.protocol === 'file:') {
      const wWin = window as SonoraFileBridgeWindow;
      if (!wWin.__SONORA_FILE_WORKER_JS__) {
        await loadClassicScript('./ffmpeg/file-bridge/sonora-worker.js');
      }
      if (!wWin.__SONORA_FILE_CORE_JS__) {
        await loadClassicScript('./ffmpeg/file-bridge/ffmpeg-core-umd.js');
      }
      if (!wWin.__SONORA_FILE_WASM_B64__) {
        await loadClassicScript('./ffmpeg/file-bridge/ffmpeg-core-wasm.js');
      }
      if (!wWin.__SONORA_FILE_WORKER_JS__) {
        throw new Error('Offline worker bridge failed to load.');
      }
      const blobUrl = URL.createObjectURL(
        new Blob([wWin.__SONORA_FILE_WORKER_JS__], { type: 'text/javascript' }),
      );
      this.workerBlobUrl = blobUrl;
      return new Worker(blobUrl);
    }

    if (import.meta.env.DEV) {
      return new Worker(new URL('../workers/ffmpeg.worker.ts', import.meta.url), {
        type: 'module',
      });
    }

    return new Worker(resolvePublicAssetUrl('ffmpeg/sonora-worker.js'), {
      type: 'module',
    });
  }

  private attachWorkerHandlers(worker: Worker): void {
    worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
      const msg = event.data;
      if (msg.type === 'PROGRESS') {
        this.progressListeners.forEach((cb) => cb(msg.event));
        return;
      }
      if (msg.type === 'LOG') {
        this.logListeners.forEach((cb) =>
          cb({ jobId: msg.jobId, level: msg.level, message: msg.message }),
        );
        return;
      }

      const pendingReq = this.pending.get(msg.id);
      if (!pendingReq) return;
      this.pending.delete(msg.id);

      if (msg.type === 'ERROR') {
        const err = new Error(msg.error);
        if (msg.details) {
          err.cause = msg.details;
        }
        pendingReq.reject(err);
        return;
      }

      if (msg.type === 'READY') {
        this.capabilities = msg.capabilities;
        this.cachedCapabilities = msg.capabilities;
        pendingReq.resolve(msg.capabilities);
      } else if (msg.type === 'ANALYZE_DONE') {
        pendingReq.resolve(msg.result);
      } else if (msg.type === 'EXTRACT_DONE') {
        pendingReq.resolve(msg.result);
      } else if (msg.type === 'PREVIEW_DONE') {
        pendingReq.resolve(msg.wavBuffer);
      }
    };

    worker.onerror = (errEvent) => {
      const reason = errEvent.message || 'FFmpeg Web Worker encountered an unexpected runtime error.';
      this.capabilities = null;
      this.initPromise = null;
      this.worker = null;
      this.rejectAllPending(reason);
    };

    worker.onmessageerror = () => {
      const reason = 'Worker message serialization failed (possible memory limit exceeded).';
      this.capabilities = null;
      this.initPromise = null;
      this.worker = null;
      this.rejectAllPending(reason);
    };
  }

  private sendRequest<T>(
    worker: Worker,
    request: WorkerRequest,
    transfer: Transferable[] = [],
  ): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      this.pending.set(request.id, {
        resolve: resolve as (val: unknown) => void,
        reject,
      });
      worker.postMessage(request, transfer);
    });
  }

  private async bootWithMode(threadMode: EngineThreadMode): Promise<EngineCapabilities> {
    this.terminateWorkerOnly();
    const worker = await this.createWorkerForEnvironment();
    this.attachWorkerHandlers(worker);
    this.worker = worker;

    const isFileMode = window.location.protocol === 'file:';
    const isMt = !isFileMode && threadMode === 'multi-thread';
    const baseSubdir = isMt ? 'ffmpeg/core-mt' : 'ffmpeg/core';

    const coreURL = resolvePublicAssetUrl(`${baseSubdir}/ffmpeg-core.js`);
    const wasmURL = resolvePublicAssetUrl(`${baseSubdir}/ffmpeg-core.wasm`);
    const workerURL = isMt
      ? resolvePublicAssetUrl(`${baseSubdir}/ffmpeg-core.worker.js`)
      : undefined;

    const id = this.nextRequestId('init');
    const hadCached = Boolean(this.cachedCapabilities);

    if (isFileMode) {
      const wWin = window as SonoraFileBridgeWindow;
      const coreCode = wWin.__SONORA_FILE_CORE_JS__;
      const wasmB64 = wWin.__SONORA_FILE_WASM_B64__;
      if (!coreCode || !wasmB64) {
        throw new Error('Offline FFmpeg WASM payload is missing.');
      }
      const wasmBuffer = decodeBase64ToArrayBuffer(wasmB64);
      const caps = await this.sendRequest<EngineCapabilities>(
        worker,
        {
          id,
          type: 'INIT',
          payload: {
            coreURL,
            wasmURL,
            threadMode: 'single-thread',
            crossOriginIsolated: false,
            useReadAheadCache: this.useReadAheadCache,
            cachedCapabilities: this.cachedCapabilities,
            inlineCoreCode: coreCode,
            inlineWasmBuffer: wasmBuffer,
          },
        },
        [wasmBuffer],
      );
      this.execCountInWorker = hadCached ? 0 : 5;
      return caps;
    }

    const caps = await this.sendRequest<EngineCapabilities>(worker, {
      id,
      type: 'INIT',
      payload: {
        coreURL,
        wasmURL,
        workerURL,
        threadMode,
        crossOriginIsolated: Boolean(window.crossOriginIsolated),
        useReadAheadCache: this.useReadAheadCache,
        cachedCapabilities: this.cachedCapabilities,
      },
    });
    this.execCountInWorker = hadCached ? 0 : 5;
    return caps;
  }

  async ensureLoaded(): Promise<EngineCapabilities> {
    if (this.capabilities && this.worker) {
      return this.capabilities;
    }
    if (this.initPromise) {
      return this.initPromise;
    }

    this.initPromise = (async () => {
      const canTryMt =
        window.location.protocol !== 'file:' &&
        Boolean(window.crossOriginIsolated) &&
        typeof SharedArrayBuffer !== 'undefined';

      if (canTryMt) {
        try {
          return await this.bootWithMode('multi-thread');
        } catch {
          // Graceful fallback to rock-solid single-threaded core
        }
      }

      try {
        return await this.bootWithMode('single-thread');
      } catch (err) {
        this.terminateWorkerOnly();
        throw err instanceof Error
          ? err
          : new Error('Unable to load the WebAssembly audio processing engine.');
      } finally {
        this.initPromise = null;
      }
    })();

    return this.initPromise;
  }

  private runSerialized<T>(task: () => Promise<T>): Promise<T> {
    const run = this.serialChain.then(task, task);
    this.serialChain = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  }

  async analyze(payload: AnalyzeJobPayload): Promise<WorkerAnalyzeResult> {
    return this.runSerialized(async () => {
      this.activeJobAbortReason = null;
      await this.ensureLoaded();
      if (!this.worker) {
        throw new Error('FFmpeg worker failed to initialize.');
      }
      if (this.activeJobAbortReason) {
        throw new Error(this.activeJobAbortReason);
      }
      const id = this.nextRequestId('analyze');
      return this.sendRequest<WorkerAnalyzeResult>(this.worker, {
        id,
        type: 'ANALYZE',
        payload,
      });
    });
  }

  async extract(payload: ExtractJobPayload): Promise<WorkerExtractResult> {
    return this.runSerialized(async () => {
      this.activeJobAbortReason = null;
      if (this.execCountInWorker >= FFmpegService.MAX_EXEC_BEFORE_RECYCLE) {
        this.terminateWorkerOnly('Recycling WebAssembly worker to keep memory bounded.');
      }
      await this.ensureLoaded();
      if (!this.worker) {
        throw new Error('FFmpeg worker failed to initialize.');
      }
      if (this.activeJobAbortReason) {
        throw new Error(this.activeJobAbortReason);
      }
      const id = this.nextRequestId('extract');
      try {
        const res = await this.sendRequest<WorkerExtractResult>(this.worker, {
          id,
          type: 'EXTRACT',
          payload: {
            ...payload,
            useReadAheadCache: payload.useReadAheadCache ?? this.useReadAheadCache,
          },
        });
        this.execCountInWorker += 3;
        return res;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (
          msg.toLowerCase().includes('memory access out of bounds') ||
          msg.toLowerCase().includes('unreachable')
        ) {
          this.terminateWorkerOnly('WebAssembly runtime reset after memory trap.');
        }
        throw err;
      }
    });
  }

  async decodeForPreview(
    jobId: string,
    inputBuffer: ArrayBuffer,
    inputExtension: string,
  ): Promise<ArrayBuffer> {
    return this.runSerialized(async () => {
      await this.ensureLoaded();
      if (!this.worker) {
        throw new Error('FFmpeg worker is not available.');
      }
      const id = this.nextRequestId('preview');
      const payload: DecodePreviewPayload = {
        jobId,
        inputBytes: inputBuffer,
        inputExtension,
      };
      return this.sendRequest<ArrayBuffer>(
        this.worker,
        { id, type: 'DECODE_PREVIEW', payload },
        [inputBuffer],
      );
    });
  }

  /**
   * Immediately terminates the active worker to stop CPU/WASM execution
   * during user cancellation without leaking orphaned background threads.
   */
  cancelActiveJob(reason = 'Processing was cancelled by the user.'): void {
    this.activeJobAbortReason = reason;
    this.terminateWorkerOnly(reason);
  }

  private terminateWorkerOnly(rejectionReason = 'Engine worker terminated.'): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    if (this.workerBlobUrl) {
      URL.revokeObjectURL(this.workerBlobUrl);
      this.workerBlobUrl = null;
    }
    this.capabilities = null;
    this.initPromise = null;
    this.execCountInWorker = 0;
    this.rejectAllPending(rejectionReason);
  }
}

export const ffmpegService = new FFmpegService();
