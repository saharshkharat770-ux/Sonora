export type EngineThreadMode = 'single-thread' | 'multi-thread';

export type EngineLoadState = 'idle' | 'loading' | 'ready' | 'error';

export interface EngineCapabilities {
  ffmpegVersion: string;
  threadMode: EngineThreadMode;
  crossOriginIsolated: boolean;
  simdEnabled: boolean;
  encoders: string[];
  decoders: string[];
  demuxers: string[];
  muxers: string[];
  loadedAtMs: number;
}

export interface ContainerMagicInfo {
  detectedContainer: string;
  mimeGuess: string;
  isLikelyMedia: boolean;
  notes?: string;
}

export interface AudioStreamInfo {
  /** Global stream index in container (e.g. 1) */
  streamIndex: number;
  /** Audio-relative stream index for FFmpeg -map 0:a:<audioIndex> */
  audioIndex: number;
  codecName: string;
  codecLongName: string;
  codecProfile?: string;
  sampleRate: number | null;
  channels: number | null;
  channelLayout: string;
  sampleFmt?: string;
  bitDepth: number | null;
  bitrateBps: number | null;
  durationSec: number | null;
  language?: string;
  title?: string;
  isDefault: boolean;
  isLosslessSource: boolean;
  decoderAvailable: boolean;
}

export interface VideoStreamInfo {
  streamIndex: number;
  codecName: string;
  codecLongName: string;
  width: number | null;
  height: number | null;
  frameRate?: string;
  bitrateBps: number | null;
}

export interface MediaAnalysisResult {
  fileName: string;
  fileSizeBytes: number;
  extension: string;
  magicInfo: ContainerMagicInfo;
  containerFormatName: string;
  containerFormatLongName: string;
  durationSec: number | null;
  overallBitrateBps: number | null;
  videoStreams: VideoStreamInfo[];
  audioStreams: AudioStreamInfo[];
  hasAudio: boolean;
  isCompatible: boolean;
  compatibilityMessage: string;
  warnings: string[];
  analysisTimeMs: number;
  metadataTags: Record<string, string>;
}
