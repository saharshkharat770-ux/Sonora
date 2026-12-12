import type { EngineCapabilities, EngineThreadMode } from '../types/media';

export interface InitWorkerPayload {
  coreURL: string;
  wasmURL: string;
  workerURL?: string;
  threadMode: EngineThreadMode;
  crossOriginIsolated: boolean;
  useReadAheadCache?: boolean;
  cachedCapabilities?: EngineCapabilities | null;
  inlineCoreCode?: string;
  inlineWasmBuffer?: ArrayBuffer;
}

export interface AnalyzeJobPayload {
  jobId: string;
  file: File;
  mountFileName: string;
}

export interface ExtractJobPayload {
  jobId: string;
  file: File;
  mountFileName: string;
  outputFileName: string;
  ffmpegArgs: string[];
  expectedDurationSec: number | null;
  useReadAheadCache?: boolean;
}

export interface DecodePreviewPayload {
  jobId: string;
  inputBytes: ArrayBuffer;
  inputExtension: string;
}

export type WorkerRequest =
  | { id: string; type: 'INIT'; payload: InitWorkerPayload }
  | { id: string; type: 'ANALYZE'; payload: AnalyzeJobPayload }
  | { id: string; type: 'EXTRACT'; payload: ExtractJobPayload }
  | { id: string; type: 'DECODE_PREVIEW'; payload: DecodePreviewPayload };

export interface RawProbeStream {
  index: number;
  codec_type?: string;
  codec_name?: string;
  codec_long_name?: string;
  profile?: string;
  sample_rate?: string;
  channels?: number;
  channel_layout?: string;
  sample_fmt?: string;
  bits_per_sample?: number;
  bits_per_raw_sample?: string;
  bit_rate?: string;
  duration?: string;
  width?: number;
  height?: number;
  r_frame_rate?: string;
  avg_frame_rate?: string;
  disposition?: {
    default?: number;
  };
  tags?: Record<string, string>;
}

export interface RawProbeFormat {
  filename?: string;
  format_name?: string;
  format_long_name?: string;
  duration?: string;
  size?: string;
  bit_rate?: string;
  tags?: Record<string, string>;
}

export interface RawProbeOutput {
  streams?: RawProbeStream[];
  format?: RawProbeFormat;
}

export interface WorkerExtractResult {
  outputBuffer: ArrayBuffer;
  outputSizeBytes: number;
  probe: RawProbeOutput;
  decodableVerified: boolean;
  decodeCheckNotes: string[];
  timings: {
    mountMs: number;
    extractMs: number;
    validateMs: number;
    readMs: number;
    totalMs: number;
  };
  logsTail: string[];
}

export interface WorkerAnalyzeResult {
  probe: RawProbeOutput;
  analysisMs: number;
  mountMs: number;
  logsTail: string[];
}

export interface WorkerProgressEvent {
  jobId: string;
  progress: number;
  timeUs: number;
  elapsedMs: number;
}

export type WorkerResponse =
  | { id: string; type: 'READY'; capabilities: EngineCapabilities }
  | { id: string; type: 'ANALYZE_DONE'; result: WorkerAnalyzeResult }
  | { id: string; type: 'EXTRACT_DONE'; result: WorkerExtractResult }
  | { id: string; type: 'PREVIEW_DONE'; wavBuffer: ArrayBuffer }
  | { type: 'PROGRESS'; event: WorkerProgressEvent }
  | { type: 'LOG'; jobId?: string; level: string; message: string }
  | { id: string; type: 'ERROR'; error: string; details?: string };
