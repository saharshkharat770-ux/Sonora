import type { MediaAnalysisResult } from './media';

export type OutputFormatId =
  | 'original'
  | 'mp3'
  | 'wav'
  | 'flac'
  | 'm4a'
  | 'aac'
  | 'ogg'
  | 'opus'
  | 'aiff';

export type ProcessingMode = 'stream-copy' | 'lossless' | 'lossy';

export type QualityOptionId =
  | 'copy'
  | 'mp3-320'
  | 'mp3-v0'
  | 'mp3-256'
  | 'mp3-192'
  | 'mp3-128'
  | 'wav-auto'
  | 'wav-16'
  | 'wav-24'
  | 'wav-32f'
  | 'flac-5'
  | 'flac-0'
  | 'flac-8'
  | 'aac-320'
  | 'aac-256'
  | 'aac-192'
  | 'aac-128'
  | 'ogg-q8'
  | 'ogg-q6'
  | 'ogg-q4'
  | 'opus-256'
  | 'opus-192'
  | 'opus-128'
  | 'opus-96'
  | 'aiff-auto'
  | 'aiff-16'
  | 'aiff-24';

export type ExtractionStage =
  | 'idle'
  | 'loading-engine'
  | 'analyzing'
  | 'extracting'
  | 'encoding'
  | 'validating'
  | 'preparing-download'
  | 'completed'
  | 'cancelled'
  | 'error';

export interface QualityPreset {
  id: QualityOptionId;
  label: string;
  shortLabel: string;
  description: string;
  bitrateKbps?: number;
  isDefault?: boolean;
}

export interface OutputFormatSpec {
  id: OutputFormatId;
  name: string;
  extension: string;
  mimeType: string;
  mode: ProcessingMode;
  requiredEncoder?: string;
  requiredMuxer?: string;
  shortDescription: string;
  useCase: string;
  qualityPresets: QualityPreset[];
  supportsHighSampleRate: boolean;
  maxChannels: number;
}

export interface OriginalCopyPlan {
  canStreamCopy: boolean;
  targetExtension: string;
  targetMuxer: string;
  targetMimeType: string;
  bitstreamFilter?: string;
  reasonIfUnsupported?: string;
  explanation: string;
}

export interface ExtractionSettings {
  audioStreamIndex: number;
  format: OutputFormatId;
  quality: QualityOptionId;
}

export interface OutputValidationResult {
  valid: boolean;
  fileExists: boolean;
  nonZeroSize: boolean;
  outputSizeBytes: number;
  detectedFormat: string;
  audioStreamCount: number;
  outputCodec: string;
  outputCodecLongName: string;
  sampleRate: number | null;
  channels: number | null;
  channelLayout: string;
  bitDepth: number | null;
  bitrateBps: number | null;
  durationSec: number | null;
  durationDeltaSec: number | null;
  decodableVerified: boolean;
  validationNotes: string[];
  errorMessage?: string;
}

export interface PerformanceTelemetry {
  engineInitMs: number;
  analysisMs: number;
  mountMs: number;
  processingMs: number;
  validationMs: number;
  workerReadMs: number;
  blobPrepMs: number;
  totalPipelineMs: number;
  inputSizeBytes: number;
  outputSizeBytes: number;
  /** Input container MB/s processed (meaningful primarily for stream copy / demuxing) */
  inputThroughputMBps: number;
  /** Output bytes generated per second of processing */
  outputThroughputMBps: number;
  /** Audio duration / processing time (e.g. 45.2x real-time) */
  realtimeFactor: number | null;
  threadMode: 'single-thread' | 'multi-thread';
  processingMode: ProcessingMode;
  usedReadAheadCache: boolean;
  directSaveWriteMs?: number;
  directSaveThroughputMBps?: number;
  browserDownloadInitMs?: number;
}

export interface ExtractionResult {
  id: string;
  sourceFileName: string;
  outputFileName: string;
  outputMimeType: string;
  outputFormat: OutputFormatId;
  outputExtension: string;
  qualityLabel: string;
  processingMode: ProcessingMode;
  processingMethodLabel: string;
  sourceAudioCodec: string;
  sourceBitrateBps: number | null;
  blob: Blob;
  objectUrl: string;
  validation: OutputValidationResult;
  telemetry: PerformanceTelemetry;
  completedAtIso: string;
  ffmpegCommandSummary: string;
}

export interface SonoraError {
  code:
    | 'EMPTY_FILE'
    | 'INVALID_MEDIA'
    | 'NO_AUDIO_STREAM'
    | 'UNSUPPORTED_CODEC'
    | 'ENGINE_LOAD_FAILED'
    | 'WORKER_CRASHED'
    | 'EXTRACTION_FAILED'
    | 'VALIDATION_FAILED'
    | 'MEMORY_ERROR'
    | 'CANCELLED'
    | 'DOWNLOAD_FAILED';
  title: string;
  message: string;
  details?: string;
  recoverable: boolean;
}

export type BatchItemStatus =
  | 'queued'
  | 'analyzing'
  | 'ready'
  | 'processing'
  | 'completed'
  | 'error'
  | 'cancelled';

export interface BatchQueueItem {
  id: string;
  file: File;
  status: BatchItemStatus;
  progress: number;
  stage: ExtractionStage;
  analysis?: MediaAnalysisResult;
  settings: ExtractionSettings;
  result?: ExtractionResult;
  error?: SonoraError;
}

export interface SessionHistoryItem {
  id: string;
  sourceFileName: string;
  outputFileName: string;
  outputFormat: OutputFormatId;
  processingMode: ProcessingMode;
  inputSizeBytes: number;
  outputSizeBytes: number;
  durationSec: number | null;
  sampleRate: number | null;
  channels: number | null;
  processingMs: number;
  inputThroughputMBps: number;
  completedAtIso: string;
}
