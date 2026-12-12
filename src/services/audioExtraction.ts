import type { AudioStreamInfo, MediaAnalysisResult } from '../types/media';
import type {
  ExtractionResult,
  ExtractionSettings,
  OutputValidationResult,
  PerformanceTelemetry,
  ProcessingMode,
} from '../types/conversion';
import type { RawProbeOutput } from '../workers/workerProtocol';
import {
  buildOutputFileName,
  createSafeMountFileName,
  sanitizeBaseName,
} from '../utils/filenameUtils';
import {
  getFormatSpec,
  getOriginalAudioCopyPlan,
  getProcessingModeLabel,
  getQualityPreset,
  inferWavEncoderCodec,
} from '../utils/formatCapabilities';
import { formatThroughputMBps } from '../utils/formatFileSize';
import { ffmpegService } from './ffmpegService';

export interface BuiltExtractionPlan {
  outputFileName: string;
  outputExtension: string;
  outputMimeType: string;
  processingMode: ProcessingMode;
  processingMethodLabel: string;
  qualityLabel: string;
  ffmpegArgs: string[];
  commandSummary: string;
}

export function buildExtractionPlan(
  analysis: MediaAnalysisResult,
  settings: ExtractionSettings,
  selectedStream: AudioStreamInfo,
): BuiltExtractionPlan {
  const trackIdx = selectedStream.audioIndex;
  const spec = getFormatSpec(settings.format);
  const preset = getQualityPreset(settings.format, settings.quality);
  const multiTrackSuffix = analysis.audioStreams.length > 1 ? `track${trackIdx + 1}` : undefined;

  const baseArgs = [
    '-v',
    'warning',
    '-i',
    '__INPUT__',
    '-map',
    `0:a:${trackIdx}`,
    '-vn',
    '-sn',
    '-dn',
    '-map_metadata',
    '0',
  ];

  if (settings.format === 'original') {
    const copyPlan = getOriginalAudioCopyPlan(selectedStream, analysis.containerFormatName);
    const outName = buildOutputFileName(analysis.fileName, copyPlan.targetExtension, multiTrackSuffix);
    const args = [...baseArgs, '-c:a', 'copy'];
    if (copyPlan.bitstreamFilter) {
      args.push('-bsf:a', copyPlan.bitstreamFilter);
    }
    if (copyPlan.targetMuxer === 'ipod' || copyPlan.targetMuxer === 'mp4') {
      args.push('-movflags', '+faststart');
    }
    args.push('-f', copyPlan.targetMuxer, '__OUTPUT__');

    return {
      outputFileName: outName,
      outputExtension: copyPlan.targetExtension,
      outputMimeType: copyPlan.targetMimeType,
      processingMode: 'stream-copy',
      processingMethodLabel: getProcessingModeLabel('stream-copy'),
      qualityLabel: `Original (${selectedStream.codecName.toUpperCase()} Stream Copy)`,
      ffmpegArgs: args,
      commandSummary: `ffmpeg -i "${sanitizeBaseName(analysis.fileName)}" -map 0:a:${trackIdx} -vn -c:a copy -f ${copyPlan.targetMuxer} "${outName}"`,
    };
  }

  const outName = buildOutputFileName(analysis.fileName, spec.extension, multiTrackSuffix);
  const args = [...baseArgs];

  if (settings.format === 'mp3') {
    args.push('-c:a', 'libmp3lame');
    switch (settings.quality) {
      case 'mp3-v0':
        args.push('-q:a', '0');
        break;
      case 'mp3-256':
        args.push('-b:a', '256k');
        break;
      case 'mp3-192':
        args.push('-b:a', '192k');
        break;
      case 'mp3-128':
        args.push('-b:a', '128k');
        break;
      case 'mp3-320':
      default:
        args.push('-b:a', '320k');
        break;
    }
    args.push('-write_xing', '1', '-id3v2_version', '3', '-f', 'mp3', '__OUTPUT__');
  } else if (settings.format === 'wav') {
    const pcmCodec = inferWavEncoderCodec(selectedStream, settings.quality, false);
    args.push('-c:a', pcmCodec, '-f', 'wav', '__OUTPUT__');
  } else if (settings.format === 'aiff') {
    const pcmCodec = inferWavEncoderCodec(selectedStream, settings.quality, true);
    args.push('-c:a', pcmCodec, '-f', 'aiff', '__OUTPUT__');
  } else if (settings.format === 'flac') {
    let level = '5';
    if (settings.quality === 'flac-0') level = '0';
    else if (settings.quality === 'flac-8') level = '8';
    args.push('-c:a', 'flac', '-compression_level', level, '-f', 'flac', '__OUTPUT__');
  } else if (settings.format === 'm4a') {
    const bitrate = preset.bitrateKbps ? `${preset.bitrateKbps}k` : '320k';
    args.push('-c:a', 'aac', '-b:a', bitrate, '-movflags', '+faststart', '-f', 'ipod', '__OUTPUT__');
  } else if (settings.format === 'aac') {
    const bitrate = preset.bitrateKbps ? `${preset.bitrateKbps}k` : '320k';
    args.push('-c:a', 'aac', '-b:a', bitrate, '-f', 'adts', '__OUTPUT__');
  } else if (settings.format === 'ogg') {
    let q = '8';
    if (settings.quality === 'ogg-q6') q = '6';
    else if (settings.quality === 'ogg-q4') q = '4';
    args.push('-c:a', 'libvorbis', '-q:a', q, '-f', 'ogg', '__OUTPUT__');
  } else if (settings.format === 'opus') {
    const bitrate = preset.bitrateKbps ? `${preset.bitrateKbps}k` : '256k';
    args.push('-c:a', 'opus', '-strict', '-2', '-b:a', bitrate, '-f', 'opus', '__OUTPUT__');
  }

  const displayArgs = args
    .map((a) => (a === '__INPUT__' ? `"${analysis.fileName}"` : a === '__OUTPUT__' ? `"${outName}"` : a))
    .join(' ');

  return {
    outputFileName: outName,
    outputExtension: spec.extension,
    outputMimeType: spec.mimeType,
    processingMode: spec.mode,
    processingMethodLabel: getProcessingModeLabel(spec.mode),
    qualityLabel: preset.shortLabel,
    ffmpegArgs: args,
    commandSummary: `ffmpeg ${displayArgs}`,
  };
}

function parseValidationResult(
  probe: RawProbeOutput,
  outputSizeBytes: number,
  expectedDurationSec: number | null,
  decodableVerified: boolean,
  decodeCheckNotes: string[],
): OutputValidationResult {
  const streams = probe.streams ?? [];
  const audioStreams = streams.filter((s) => s.codec_type === 'audio');
  const primaryAudio = audioStreams[0];
  const format = probe.format ?? {};

  const outDuration =
    Number.parseFloat(primaryAudio?.duration ?? format.duration ?? '') || null;
  const sampleRate = primaryAudio?.sample_rate ? Number.parseInt(primaryAudio.sample_rate, 10) : null;
  const channels = primaryAudio?.channels ?? null;
  const bitDepthRaw = primaryAudio?.bits_per_raw_sample
    ? Number.parseInt(primaryAudio.bits_per_raw_sample, 10)
    : primaryAudio?.bits_per_sample ?? null;
  const bitrateBps =
    Number.parseInt(primaryAudio?.bit_rate ?? format.bit_rate ?? '', 10) || null;

  const durationDeltaSec =
    expectedDurationSec !== null && outDuration !== null
      ? Math.abs(outDuration - expectedDurationSec)
      : null;

  const notes = [...decodeCheckNotes];
  let valid = outputSizeBytes > 0 && audioStreams.length > 0;
  let errorMessage: string | undefined;

  if (!valid) {
    errorMessage = 'Generated output has no valid audio stream or is 0 bytes.';
  } else if (
    expectedDurationSec &&
    expectedDurationSec > 3 &&
    outDuration !== null &&
    outDuration < expectedDurationSec * 0.85 &&
    expectedDurationSec - outDuration > 2.0
  ) {
    valid = false;
    errorMessage = `Output audio appears truncated (${outDuration.toFixed(1)}s extracted vs ${expectedDurationSec.toFixed(1)}s source duration).`;
  } else if (durationDeltaSec !== null) {
    notes.push(`Duration verified within ${durationDeltaSec.toFixed(2)}s of source.`);
  }

  return {
    valid,
    fileExists: outputSizeBytes > 0,
    nonZeroSize: outputSizeBytes > 0,
    outputSizeBytes,
    detectedFormat: format.format_long_name ?? format.format_name ?? 'Verified Audio Container',
    audioStreamCount: audioStreams.length,
    outputCodec: primaryAudio?.codec_name ?? 'unknown',
    outputCodecLongName: primaryAudio?.codec_long_name ?? primaryAudio?.codec_name ?? 'Unknown',
    sampleRate: sampleRate && Number.isFinite(sampleRate) ? sampleRate : null,
    channels,
    channelLayout: primaryAudio?.channel_layout ?? (channels === 1 ? 'mono' : channels === 2 ? 'stereo' : `${channels ?? '?'}ch`),
    bitDepth: bitDepthRaw && bitDepthRaw > 0 ? bitDepthRaw : null,
    bitrateBps: bitrateBps && Number.isFinite(bitrateBps) ? bitrateBps : null,
    durationSec: outDuration,
    durationDeltaSec,
    decodableVerified,
    validationNotes: notes,
    errorMessage,
  };
}

export async function runAudioExtraction(
  file: File,
  analysis: MediaAnalysisResult,
  settings: ExtractionSettings,
): Promise<ExtractionResult> {
  const selectedStream =
    analysis.audioStreams.find((s) => s.audioIndex === settings.audioStreamIndex) ??
    analysis.audioStreams[0];

  if (!selectedStream) {
    throw new Error('Selected audio track was not found in the analyzed media.');
  }

  if (settings.format !== 'original' && !selectedStream.decoderAvailable) {
    throw new Error(
      `The audio codec "${selectedStream.codecName}" does not have a decoder in this build. Please select "Original Audio" to preserve the raw stream without decoding.`,
    );
  }

  const plan = buildExtractionPlan(analysis, settings, selectedStream);
  const jobId = `ext_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const mountFileName = createSafeMountFileName(file.name, jobId);

  const expectedDurationSec = selectedStream.durationSec ?? analysis.durationSec;
  const capabilitiesBefore = ffmpegService.getCapabilities();
  const initStart = performance.now();
  const capabilities = await ffmpegService.ensureLoaded();
  const engineInitMs = capabilitiesBefore ? 0 : performance.now() - initStart;

  const workerResult = await ffmpegService.extract({
    jobId,
    file,
    mountFileName,
    outputFileName: `sonora_out.${plan.outputExtension}`,
    ffmpegArgs: plan.ffmpegArgs,
    expectedDurationSec,
  });

  const validation = parseValidationResult(
    workerResult.probe,
    workerResult.outputSizeBytes,
    expectedDurationSec,
    workerResult.decodableVerified,
    workerResult.decodeCheckNotes,
  );

  if (!validation.valid) {
    throw new Error(validation.errorMessage ?? 'Output validation failed.');
  }

  const blobStart = performance.now();
  const blob = new Blob([workerResult.outputBuffer], { type: plan.outputMimeType });
  const objectUrl = URL.createObjectURL(blob);
  const blobPrepMs = performance.now() - blobStart;

  const processingMs = workerResult.timings.extractMs;
  const inputThroughputMBps = formatThroughputMBps(file.size, processingMs);
  const outputThroughputMBps = formatThroughputMBps(workerResult.outputSizeBytes, processingMs);
  const sourceDuration = validation.durationSec ?? expectedDurationSec;
  const realtimeFactor =
    sourceDuration && processingMs > 0 ? sourceDuration / (processingMs / 1000) : null;

  const telemetry: PerformanceTelemetry = {
    engineInitMs,
    analysisMs: analysis.analysisTimeMs,
    mountMs: workerResult.timings.mountMs,
    processingMs,
    validationMs: workerResult.timings.validateMs,
    workerReadMs: workerResult.timings.readMs,
    blobPrepMs,
    totalPipelineMs:
      engineInitMs + workerResult.timings.totalMs + blobPrepMs,
    inputSizeBytes: file.size,
    outputSizeBytes: workerResult.outputSizeBytes,
    inputThroughputMBps,
    outputThroughputMBps,
    realtimeFactor,
    threadMode: capabilities.threadMode,
    processingMode: plan.processingMode,
    usedReadAheadCache: true,
  };

  return {
    id: jobId,
    sourceFileName: file.name,
    outputFileName: plan.outputFileName,
    outputMimeType: plan.outputMimeType,
    outputFormat: settings.format,
    outputExtension: plan.outputExtension,
    qualityLabel: plan.qualityLabel,
    processingMode: plan.processingMode,
    processingMethodLabel: plan.processingMethodLabel,
    sourceAudioCodec: selectedStream.codecName,
    sourceBitrateBps: selectedStream.bitrateBps,
    blob,
    objectUrl,
    validation,
    telemetry,
    completedAtIso: new Date().toISOString(),
    ffmpegCommandSummary: plan.commandSummary,
  };
}
