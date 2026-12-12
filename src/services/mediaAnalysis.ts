import type {
  AudioStreamInfo,
  EngineCapabilities,
  MediaAnalysisResult,
  VideoStreamInfo,
} from '../types/media';
import type { SonoraError } from '../types/conversion';
import type { RawProbeOutput, RawProbeStream } from '../workers/workerProtocol';
import { inspectFileMagicBytes, getLargeFileMemoryWarning } from '../utils/fileValidation';
import { createSafeMountFileName, getFileExtension } from '../utils/filenameUtils';
import { ffmpegService } from './ffmpegService';

const LOSSLESS_AUDIO_CODECS = new Set([
  'flac',
  'alac',
  'wavpack',
  'tta',
  'truehd',
  'mlp',
  'pcm_u8',
  'pcm_s8',
  'pcm_s8_planar',
  'pcm_s16le',
  'pcm_s16be',
  'pcm_s16le_planar',
  'pcm_s16be_planar',
  'pcm_s24le',
  'pcm_s24be',
  'pcm_s24le_planar',
  'pcm_s24be_planar',
  'pcm_s32le',
  'pcm_s32be',
  'pcm_s32le_planar',
  'pcm_s32be_planar',
  'pcm_f32le',
  'pcm_f32be',
  'pcm_f64le',
  'pcm_f64be',
]);

function parseOptionalNumber(raw: string | number | undefined): number | null {
  if (raw === undefined || raw === null || raw === '') return null;
  const num = typeof raw === 'number' ? raw : Number.parseFloat(raw);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function inferChannelLayout(channels: number | null, rawLayout?: string): string {
  if (rawLayout && rawLayout.trim()) {
    return rawLayout.trim();
  }
  if (channels === 1) return 'mono';
  if (channels === 2) return 'stereo';
  if (channels === 3) return '2.1';
  if (channels === 6) return '5.1';
  if (channels === 8) return '7.1';
  return channels ? `${channels} channels` : 'unknown';
}

function inferBitDepth(stream: RawProbeStream): number | null {
  const rawBits = parseOptionalNumber(stream.bits_per_raw_sample);
  if (rawBits) return rawBits;
  if (stream.bits_per_sample && stream.bits_per_sample > 0) {
    return stream.bits_per_sample;
  }
  const fmt = (stream.sample_fmt ?? '').toLowerCase();
  if (fmt.startsWith('u8') || fmt.startsWith('s8')) return 8;
  if (fmt.startsWith('s16')) return 16;
  if (fmt.startsWith('s32')) return 32;
  if (fmt.startsWith('flt')) return 32;
  if (fmt.startsWith('dbl')) return 64;
  return null;
}

export function mapProbeToAnalysis(
  file: File,
  magicInfo: MediaAnalysisResult['magicInfo'],
  probe: RawProbeOutput,
  capabilities: EngineCapabilities | null,
  analysisTimeMs: number,
): MediaAnalysisResult {
  const streams = probe.streams ?? [];
  const format = probe.format ?? {};

  const decoderSet = new Set(capabilities?.decoders ?? []);
  const videoStreams: VideoStreamInfo[] = [];
  const audioStreams: AudioStreamInfo[] = [];
  let audioCounter = 0;

  for (const s of streams) {
    if (s.codec_type === 'video') {
      videoStreams.push({
        streamIndex: s.index,
        codecName: s.codec_name ?? 'unknown',
        codecLongName: s.codec_long_name ?? s.codec_name ?? 'Unknown video codec',
        width: s.width ?? null,
        height: s.height ?? null,
        frameRate: s.avg_frame_rate && s.avg_frame_rate !== '0/0' ? s.avg_frame_rate : s.r_frame_rate,
        bitrateBps: parseOptionalNumber(s.bit_rate),
      });
    } else if (s.codec_type === 'audio') {
      const codecName = (s.codec_name ?? 'unknown').toLowerCase();
      const channels = s.channels ?? null;
      const streamDuration = parseOptionalNumber(s.duration) ?? parseOptionalNumber(format.duration);
      const decoderAvailable =
        decoderSet.size === 0 ||
        decoderSet.has(codecName) ||
        (codecName === 'dts' && decoderSet.has('dca'));

      audioStreams.push({
        streamIndex: s.index,
        audioIndex: audioCounter,
        codecName,
        codecLongName: s.codec_long_name ?? codecName.toUpperCase(),
        codecProfile: s.profile,
        sampleRate: parseOptionalNumber(s.sample_rate),
        channels,
        channelLayout: inferChannelLayout(channels, s.channel_layout),
        sampleFmt: s.sample_fmt,
        bitDepth: inferBitDepth(s),
        bitrateBps: parseOptionalNumber(s.bit_rate),
        durationSec: streamDuration,
        language: s.tags?.language ?? s.tags?.LANGUAGE,
        title: s.tags?.title ?? s.tags?.TITLE,
        isDefault: Boolean(s.disposition?.default === 1),
        isLosslessSource: LOSSLESS_AUDIO_CODECS.has(codecName),
        decoderAvailable,
      });
      audioCounter += 1;
    }
  }

  const formatDuration =
    parseOptionalNumber(format.duration) ??
    audioStreams.find((a) => a.durationSec !== null)?.durationSec ??
    null;

  const overallBitrate = parseOptionalNumber(format.bit_rate);

  // If a single audio stream lacks per-stream bitrate and there's no video stream, format bitrate applies directly
  if (audioStreams.length === 1 && !audioStreams[0].bitrateBps && videoStreams.length === 0 && overallBitrate) {
    audioStreams[0].bitrateBps = overallBitrate;
  }

  const warnings: string[] = [];
  const memoryWarning = getLargeFileMemoryWarning(file.size);
  if (memoryWarning) {
    warnings.push(memoryWarning);
  }
  if (!formatDuration) {
    warnings.push(
      'Container did not report total duration in header; extraction progress will be measured continuously without a percentage cap.',
    );
  }

  const hasAudio = audioStreams.length > 0;
  let isCompatible = hasAudio;
  let compatibilityMessage = hasAudio
    ? `Ready — detected ${audioStreams.length} audio ${audioStreams.length === 1 ? 'track' : 'tracks'}.`
    : 'No audio stream was detected inside this media file.';

  if (hasAudio && audioStreams.every((a) => !a.decoderAvailable)) {
    compatibilityMessage =
      'Audio stream detected, but its codec lacks a compiled decoder in this WASM build. Original Stream Copy may still work.';
    warnings.push(compatibilityMessage);
    isCompatible = true;
  }

  return {
    fileName: file.name,
    fileSizeBytes: file.size,
    extension: getFileExtension(file.name),
    magicInfo,
    containerFormatName: format.format_name ?? magicInfo.detectedContainer,
    containerFormatLongName: format.format_long_name ?? magicInfo.detectedContainer,
    durationSec: formatDuration,
    overallBitrateBps: overallBitrate,
    videoStreams,
    audioStreams,
    hasAudio,
    isCompatible,
    compatibilityMessage,
    warnings,
    analysisTimeMs,
    metadataTags: format.tags ?? {},
  };
}

export function toSonoraError(err: unknown, fallbackTitle: string): SonoraError {
  const message = err instanceof Error ? err.message : String(err);
  const details = err instanceof Error && typeof err.cause === 'string' ? err.cause : undefined;
  const lower = message.toLowerCase();

  if (lower.includes('cancelled')) {
    return {
      code: 'CANCELLED',
      title: 'Extraction Cancelled',
      message,
      recoverable: true,
    };
  }
  if (lower.includes('is 0 bytes') || lower.includes('contains 0 bytes')) {
    return {
      code: 'EMPTY_FILE',
      title: 'Empty File',
      message: 'The selected file contains 0 bytes and has no media data.',
      recoverable: false,
    };
  }
  if (lower.includes('out of memory') || lower.includes('oom') || lower.includes('allocation')) {
    return {
      code: 'MEMORY_ERROR',
      title: 'Browser Memory Limit Reached',
      message:
        'This operation exceeded available WebAssembly tab memory. Try Original Stream Copy or a compressed output (MP3/M4A/Opus) instead of huge uncompressed WAV.',
      details: message,
      recoverable: true,
    };
  }
  if (lower.includes('load') && (lower.includes('core') || lower.includes('wasm') || lower.includes('fetch'))) {
    return {
      code: 'ENGINE_LOAD_FAILED',
      title: 'Media Engine Failed to Load',
      message,
      details,
      recoverable: true,
    };
  }
  if (lower.includes('worker')) {
    return {
      code: 'WORKER_CRASHED',
      title: 'Processing Worker Interrupted',
      message,
      details,
      recoverable: true,
    };
  }
  if (lower.includes('validation failed') || lower.includes('decode verification')) {
    return {
      code: 'VALIDATION_FAILED',
      title: 'Output Integrity Verification Failed',
      message,
      details,
      recoverable: true,
    };
  }
  if (
    lower.includes('invalid data') ||
    lower.includes('moov atom not found') ||
    lower.includes('unable to inspect') ||
    lower.includes('unable to parse')
  ) {
    return {
      code: 'INVALID_MEDIA',
      title: 'Unreadable or Corrupted Media File',
      message:
        'FFmpeg could not parse a valid container or stream header from this file. The file may be corrupted, truncated, or an unsupported non-media binary.',
      details: details ?? message,
      recoverable: false,
    };
  }

  return {
    code: 'EXTRACTION_FAILED',
    title: fallbackTitle,
    message,
    details,
    recoverable: true,
  };
}

export async function analyzeMediaFile(file: File): Promise<MediaAnalysisResult> {
  const totalStart = performance.now();
  const magicInfo = await inspectFileMagicBytes(file);

  if (file.size === 0) {
    const emptyErr: SonoraError = {
      code: 'EMPTY_FILE',
      title: 'Empty File',
      message: `"${file.name}" is 0 bytes and cannot contain media streams.`,
      recoverable: false,
    };
    throw Object.assign(new Error(emptyErr.message), { sonoraError: emptyErr });
  }

  const jobId = `probe_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const mountFileName = createSafeMountFileName(file.name, jobId);

  const workerResult = await ffmpegService.analyze({
    jobId,
    file,
    mountFileName,
  });

  const analysis = mapProbeToAnalysis(
    file,
    magicInfo,
    workerResult.probe,
    ffmpegService.getCapabilities(),
    performance.now() - totalStart,
  );

  if (!analysis.hasAudio) {
    const noAudioErr: SonoraError = {
      code: 'NO_AUDIO_STREAM',
      title: 'No Audio Track Found',
      message: `"${file.name}" (${analysis.containerFormatLongName}) does not contain an audio stream.`,
      recoverable: false,
    };
    throw Object.assign(new Error(noAudioErr.message), {
      sonoraError: noAudioErr,
      analysis,
    });
  }

  return analysis;
}
