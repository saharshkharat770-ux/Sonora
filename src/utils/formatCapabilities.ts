import type { AudioStreamInfo, EngineCapabilities } from '../types/media';
import type {
  OriginalCopyPlan,
  OutputFormatId,
  OutputFormatSpec,
  ProcessingMode,
  QualityOptionId,
  QualityPreset,
} from '../types/conversion';

export const OUTPUT_FORMAT_CATALOG: OutputFormatSpec[] = [
  {
    id: 'original',
    name: 'Original Audio',
    extension: 'auto',
    mimeType: 'application/octet-stream',
    mode: 'stream-copy',
    shortDescription: 'Direct stream copy without re-encoding',
    useCase: 'Maximum fidelity, zero generation loss, fastest extraction',
    supportsHighSampleRate: true,
    maxChannels: 32,
    qualityPresets: [
      {
        id: 'copy',
        label: 'Original Stream Copy (No Re-encoding)',
        shortLabel: 'Lossless Copy',
        description: 'Copies original encoded audio packets directly into a compatible container.',
        isDefault: true,
      },
    ],
  },
  {
    id: 'mp3',
    name: 'MP3',
    extension: 'mp3',
    mimeType: 'audio/mpeg',
    mode: 'lossy',
    requiredEncoder: 'libmp3lame',
    requiredMuxer: 'mp3',
    shortDescription: 'Universal compatibility (libmp3lame)',
    useCase: 'Portable players, legacy devices, podcasts, everyday sharing',
    supportsHighSampleRate: false, // MP3 spec max 48 kHz
    maxChannels: 2,
    qualityPresets: [
      {
        id: 'mp3-320',
        label: '320 kbps CBR (Maximum MP3 Bitrate)',
        shortLabel: '320 kbps CBR',
        description: 'Constant 320 kbps — highest standard MP3 bitrate via libmp3lame.',
        bitrateKbps: 320,
        isDefault: true,
      },
      {
        id: 'mp3-v0',
        label: 'High-Quality VBR (V0 ~245 kbps avg)',
        shortLabel: 'VBR V0',
        description: 'Variable bitrate (-q:a 0) allocating bits dynamically to complex passages.',
        bitrateKbps: 245,
      },
      {
        id: 'mp3-256',
        label: '256 kbps CBR',
        shortLabel: '256 kbps CBR',
        description: 'High constant bitrate with smaller size than 320 kbps.',
        bitrateKbps: 256,
      },
      {
        id: 'mp3-192',
        label: '192 kbps CBR',
        shortLabel: '192 kbps CBR',
        description: 'Balanced speech and music quality.',
        bitrateKbps: 192,
      },
      {
        id: 'mp3-128',
        label: '128 kbps CBR',
        shortLabel: '128 kbps CBR',
        description: 'Compact file size for voice and previews.',
        bitrateKbps: 128,
      },
    ],
  },
  {
    id: 'wav',
    name: 'WAV',
    extension: 'wav',
    mimeType: 'audio/wav',
    mode: 'lossless',
    requiredEncoder: 'pcm_s16le',
    requiredMuxer: 'wav',
    shortDescription: 'Uncompressed lossless PCM audio',
    useCase: 'DAWs, video editing, mastering, zero compression',
    supportsHighSampleRate: true,
    maxChannels: 16,
    qualityPresets: [
      {
        id: 'wav-auto',
        label: 'Auto (Preserve Source Bit Depth)',
        shortLabel: 'Auto PCM',
        description: 'Matches source PCM bit depth (or 24-bit PCM when decoding float codecs).',
        isDefault: true,
      },
      {
        id: 'wav-16',
        label: '16-bit Signed PCM (CD Standard)',
        shortLabel: '16-bit PCM',
        description: 'Universal 16-bit integer PCM (pcm_s16le).',
      },
      {
        id: 'wav-24',
        label: '24-bit Signed PCM (Studio)',
        shortLabel: '24-bit PCM',
        description: 'High-headroom 24-bit integer PCM (pcm_s24le).',
      },
      {
        id: 'wav-32f',
        label: '32-bit Floating-Point PCM',
        shortLabel: '32-bit Float',
        description: 'IEEE 32-bit floating-point PCM (pcm_f32le).',
      },
    ],
  },
  {
    id: 'flac',
    name: 'FLAC',
    extension: 'flac',
    mimeType: 'audio/flac',
    mode: 'lossless',
    requiredEncoder: 'flac',
    requiredMuxer: 'flac',
    shortDescription: 'Lossless compressed archive audio',
    useCase: 'Archival, hi-fi playback, lossless editing at ~50% WAV size',
    supportsHighSampleRate: true,
    maxChannels: 8,
    qualityPresets: [
      {
        id: 'flac-5',
        label: 'Balanced Lossless (Level 5)',
        shortLabel: 'Level 5',
        description: '100% lossless FLAC with balanced encoding speed and size.',
        isDefault: true,
      },
      {
        id: 'flac-0',
        label: 'Fastest Lossless (Level 0)',
        shortLabel: 'Level 0 (Fast)',
        description: '100% lossless FLAC optimized for maximum encoding speed.',
      },
      {
        id: 'flac-8',
        label: 'Smallest Lossless (Level 8)',
        shortLabel: 'Level 8 (Compact)',
        description: '100% lossless FLAC with maximum compression ratio.',
      },
    ],
  },
  {
    id: 'm4a',
    name: 'M4A (AAC)',
    extension: 'm4a',
    mimeType: 'audio/mp4',
    mode: 'lossy',
    requiredEncoder: 'aac',
    requiredMuxer: 'ipod',
    shortDescription: 'Modern AAC in MP4 audio container',
    useCase: 'Apple devices, modern web & mobile playback',
    supportsHighSampleRate: true,
    maxChannels: 8,
    qualityPresets: [
      {
        id: 'aac-320',
        label: '320 kbps AAC-LC',
        shortLabel: '320 kbps',
        description: 'Maximum AAC bitrate for transparent high-bitrate encoding.',
        bitrateKbps: 320,
        isDefault: true,
      },
      {
        id: 'aac-256',
        label: '256 kbps AAC-LC',
        shortLabel: '256 kbps',
        description: 'High-efficiency transparent AAC quality.',
        bitrateKbps: 256,
      },
      {
        id: 'aac-192',
        label: '192 kbps AAC-LC',
        shortLabel: '192 kbps',
        description: 'Great quality-to-size balance.',
        bitrateKbps: 192,
      },
      {
        id: 'aac-128',
        label: '128 kbps AAC-LC',
        shortLabel: '128 kbps',
        description: 'Compact modern streaming bitrate.',
        bitrateKbps: 128,
      },
    ],
  },
  {
    id: 'aac',
    name: 'AAC (ADTS)',
    extension: 'aac',
    mimeType: 'audio/aac',
    mode: 'lossy',
    requiredEncoder: 'aac',
    requiredMuxer: 'adts',
    shortDescription: 'Raw ADTS AAC elementary stream',
    useCase: 'Broadcast, hardware decoders, raw AAC pipelines',
    supportsHighSampleRate: true,
    maxChannels: 8,
    qualityPresets: [
      {
        id: 'aac-320',
        label: '320 kbps AAC ADTS',
        shortLabel: '320 kbps',
        description: 'High-bitrate raw ADTS AAC stream.',
        bitrateKbps: 320,
        isDefault: true,
      },
      {
        id: 'aac-256',
        label: '256 kbps AAC ADTS',
        shortLabel: '256 kbps',
        description: 'High-quality raw ADTS AAC stream.',
        bitrateKbps: 256,
      },
      {
        id: 'aac-192',
        label: '192 kbps AAC ADTS',
        shortLabel: '192 kbps',
        description: 'Balanced raw ADTS AAC stream.',
        bitrateKbps: 192,
      },
      {
        id: 'aac-128',
        label: '128 kbps AAC ADTS',
        shortLabel: '128 kbps',
        description: 'Compact raw ADTS AAC stream.',
        bitrateKbps: 128,
      },
    ],
  },
  {
    id: 'ogg',
    name: 'OGG (Vorbis)',
    extension: 'ogg',
    mimeType: 'audio/ogg',
    mode: 'lossy',
    requiredEncoder: 'libvorbis',
    requiredMuxer: 'ogg',
    shortDescription: 'Open-source Vorbis audio (libvorbis)',
    useCase: 'Game engines, Linux/open media workflows, web audio',
    supportsHighSampleRate: true,
    maxChannels: 8,
    qualityPresets: [
      {
        id: 'ogg-q8',
        label: 'High Quality (-q:a 8, ~256 kbps)',
        shortLabel: 'Quality 8 (~256k)',
        description: 'High-fidelity VBR Vorbis encoding.',
        bitrateKbps: 256,
        isDefault: true,
      },
      {
        id: 'ogg-q6',
        label: 'Standard Quality (-q:a 6, ~192 kbps)',
        shortLabel: 'Quality 6 (~192k)',
        description: 'Transparent everyday VBR Vorbis encoding.',
        bitrateKbps: 192,
      },
      {
        id: 'ogg-q4',
        label: 'Compact (-q:a 4, ~128 kbps)',
        shortLabel: 'Quality 4 (~128k)',
        description: 'Smaller VBR Vorbis output.',
        bitrateKbps: 128,
      },
    ],
  },
  {
    id: 'opus',
    name: 'OPUS',
    extension: 'opus',
    mimeType: 'audio/opus',
    mode: 'lossy',
    requiredEncoder: 'opus',
    requiredMuxer: 'opus',
    shortDescription: 'Ultra-efficient modern codec (FFmpeg Opus)',
    useCase: 'Modern speech & music compression, compact web audio',
    supportsHighSampleRate: false, // Opus internal clock is 48 kHz
    maxChannels: 2,
    qualityPresets: [
      {
        id: 'opus-256',
        label: '256 kbps Opus',
        shortLabel: '256 kbps',
        description: 'Near-transparent Opus bitrate for music and surround.',
        bitrateKbps: 256,
        isDefault: true,
      },
      {
        id: 'opus-192',
        label: '192 kbps Opus',
        shortLabel: '192 kbps',
        description: 'High-fidelity Opus compression.',
        bitrateKbps: 192,
      },
      {
        id: 'opus-128',
        label: '128 kbps Opus',
        shortLabel: '128 kbps',
        description: 'Transparent stereo Opus sweet spot.',
        bitrateKbps: 128,
      },
      {
        id: 'opus-96',
        label: '96 kbps Opus',
        shortLabel: '96 kbps',
        description: 'Compact speech/music bitrate.',
        bitrateKbps: 96,
      },
    ],
  },
  {
    id: 'aiff',
    name: 'AIFF',
    extension: 'aiff',
    mimeType: 'audio/aiff',
    mode: 'lossless',
    requiredEncoder: 'pcm_s16be',
    requiredMuxer: 'aiff',
    shortDescription: 'Uncompressed Apple/studio PCM (big-endian)',
    useCase: 'Logic Pro, Pro Tools, macOS broadcast workflows',
    supportsHighSampleRate: true,
    maxChannels: 16,
    qualityPresets: [
      {
        id: 'aiff-auto',
        label: 'Auto (Preserve Source Bit Depth)',
        shortLabel: 'Auto PCM',
        description: 'Big-endian PCM matching source depth (or 24-bit for float codecs).',
        isDefault: true,
      },
      {
        id: 'aiff-16',
        label: '16-bit Big-Endian PCM',
        shortLabel: '16-bit PCM',
        description: 'Standard 16-bit AIFF (pcm_s16be).',
      },
      {
        id: 'aiff-24',
        label: '24-bit Big-Endian PCM',
        shortLabel: '24-bit PCM',
        description: 'Studio 24-bit AIFF (pcm_s24be).',
      },
    ],
  },
];

export function getFormatSpec(formatId: OutputFormatId): OutputFormatSpec {
  return OUTPUT_FORMAT_CATALOG.find((item) => item.id === formatId) ?? OUTPUT_FORMAT_CATALOG[0];
}

export function getDefaultQualityForFormat(formatId: OutputFormatId): QualityOptionId {
  const spec = getFormatSpec(formatId);
  const preset = spec.qualityPresets.find((p) => p.isDefault) ?? spec.qualityPresets[0];
  return preset.id;
}

export function getQualityPreset(formatId: OutputFormatId, qualityId: QualityOptionId): QualityPreset {
  const spec = getFormatSpec(formatId);
  return (
    spec.qualityPresets.find((p) => p.id === qualityId) ??
    spec.qualityPresets.find((p) => p.isDefault) ??
    spec.qualityPresets[0]
  );
}

/**
 * Only exposes output formats whose required encoder and muxer were verified
 * as present in the active FFmpeg.wasm core build.
 */
export function getAvailableOutputFormats(capabilities: EngineCapabilities | null): OutputFormatSpec[] {
  if (!capabilities) {
    return OUTPUT_FORMAT_CATALOG;
  }
  const encoderSet = new Set(capabilities.encoders);
  const muxerSet = new Set(capabilities.muxers);

  return OUTPUT_FORMAT_CATALOG.filter((fmt) => {
    if (fmt.id === 'original') return true;
    const encOk = !fmt.requiredEncoder || encoderSet.has(fmt.requiredEncoder);
    const muxOk = !fmt.requiredMuxer || muxerSet.has(fmt.requiredMuxer);
    return encOk && muxOk;
  });
}

/**
 * Maps an input audio codec + container to a valid native destination container
 * for Mode A (stream copy) with zero re-encoding.
 */
export function getOriginalAudioCopyPlan(
  stream: AudioStreamInfo | undefined,
  sourceContainerFormat = '',
): OriginalCopyPlan {
  if (!stream) {
    return {
      canStreamCopy: false,
      targetExtension: 'm4a',
      targetMuxer: 'ipod',
      targetMimeType: 'audio/mp4',
      reasonIfUnsupported: 'No audio stream detected to copy.',
      explanation: 'Select a valid audio track first.',
    };
  }

  const codec = stream.codecName.toLowerCase();
  const container = sourceContainerFormat.toLowerCase();

  if (codec === 'aac') {
    const needsAdtsToAsc =
      container.includes('mpegts') ||
      container.includes('flv') ||
      container.includes('aac') ||
      container.includes('mpeg');
    return {
      canStreamCopy: true,
      targetExtension: 'm4a',
      targetMuxer: 'ipod',
      targetMimeType: 'audio/mp4',
      bitstreamFilter: needsAdtsToAsc ? 'aac_adtstoasc' : undefined,
      explanation:
        'AAC stream packets will be copied verbatim into an .m4a container without decoding or re-encoding.',
    };
  }

  if (codec === 'mp3') {
    return {
      canStreamCopy: true,
      targetExtension: 'mp3',
      targetMuxer: 'mp3',
      targetMimeType: 'audio/mpeg',
      explanation: 'MP3 frames will be copied verbatim into an .mp3 file without re-encoding.',
    };
  }

  if (codec === 'mp2') {
    return {
      canStreamCopy: true,
      targetExtension: 'mp2',
      targetMuxer: 'mp2',
      targetMimeType: 'audio/mpeg',
      explanation: 'MPEG Layer II audio will be copied verbatim into an .mp2 stream.',
    };
  }

  if (codec === 'opus') {
    return {
      canStreamCopy: true,
      targetExtension: 'opus',
      targetMuxer: 'opus',
      targetMimeType: 'audio/opus',
      explanation: 'Opus packets will be copied verbatim into an Ogg Opus (.opus) container.',
    };
  }

  if (codec === 'vorbis') {
    return {
      canStreamCopy: true,
      targetExtension: 'ogg',
      targetMuxer: 'ogg',
      targetMimeType: 'audio/ogg',
      explanation: 'Vorbis packets will be copied verbatim into an Ogg (.ogg) container.',
    };
  }

  if (codec === 'flac') {
    return {
      canStreamCopy: true,
      targetExtension: 'flac',
      targetMuxer: 'flac',
      targetMimeType: 'audio/flac',
      explanation: 'FLAC lossless frames will be copied verbatim into a .flac file.',
    };
  }

  if (codec === 'alac') {
    return {
      canStreamCopy: true,
      targetExtension: 'm4a',
      targetMuxer: 'ipod',
      targetMimeType: 'audio/mp4',
      explanation: 'Apple Lossless (ALAC) packets will be copied verbatim into an .m4a container.',
    };
  }

  if (
    codec === 'pcm_s16le' ||
    codec === 'pcm_s24le' ||
    codec === 'pcm_s32le' ||
    codec === 'pcm_u8' ||
    codec === 'pcm_f32le' ||
    codec === 'pcm_f64le' ||
    codec === 'pcm_alaw' ||
    codec === 'pcm_mulaw'
  ) {
    return {
      canStreamCopy: true,
      targetExtension: 'wav',
      targetMuxer: 'wav',
      targetMimeType: 'audio/wav',
      explanation: `Uncompressed ${codec.toUpperCase()} samples will be copied verbatim into a .wav container.`,
    };
  }

  if (codec === 'pcm_s16be' || codec === 'pcm_s24be' || codec === 'pcm_s32be') {
    return {
      canStreamCopy: true,
      targetExtension: 'aiff',
      targetMuxer: 'aiff',
      targetMimeType: 'audio/aiff',
      explanation: `Big-endian ${codec.toUpperCase()} samples will be copied verbatim into an .aiff container.`,
    };
  }

  if (codec === 'ac3') {
    return {
      canStreamCopy: true,
      targetExtension: 'ac3',
      targetMuxer: 'ac3',
      targetMimeType: 'audio/ac3',
      explanation: 'Dolby Digital (AC-3) packets will be copied verbatim into an .ac3 file.',
    };
  }

  if (codec === 'eac3') {
    return {
      canStreamCopy: true,
      targetExtension: 'eac3',
      targetMuxer: 'eac3',
      targetMimeType: 'audio/eac3',
      explanation: 'Dolby Digital Plus (E-AC-3) packets will be copied verbatim into an .eac3 file.',
    };
  }

  if (codec === 'wmav1' || codec === 'wmav2' || codec === 'wmapro') {
    return {
      canStreamCopy: true,
      targetExtension: 'wma',
      targetMuxer: 'asf',
      targetMimeType: 'audio/x-ms-wma',
      explanation: 'Windows Media Audio packets will be copied verbatim into a .wma container.',
    };
  }

  // Fallback for DTS, TrueHD, ADPCM, etc.: Matroska Audio (.mka) supports arbitrary stream copying
  return {
    canStreamCopy: true,
    targetExtension: 'mka',
    targetMuxer: 'matroska',
    targetMimeType: 'audio/x-matroska',
    explanation: `Source codec (${codec}) will be copied verbatim into a Matroska Audio (.mka) container without re-encoding.`,
  };
}

export function getProcessingModeLabel(mode: ProcessingMode): string {
  switch (mode) {
    case 'stream-copy':
      return 'Mode A: Original Stream Copy (No Re-encoding)';
    case 'lossless':
      return 'Mode B: Lossless PCM / FLAC Conversion';
    case 'lossy':
      return 'Mode C: High-Quality Lossy Conversion';
  }
}

export function getQualityTransparencyNotices(
  stream: AudioStreamInfo | undefined,
  formatId: OutputFormatId,
  qualityId: QualityOptionId,
): string[] {
  if (!stream) return [];
  const notices: string[] = [];
  const spec = getFormatSpec(formatId);
  const preset = getQualityPreset(formatId, qualityId);

  if (formatId === 'original') {
    return notices;
  }

  if (spec.mode === 'lossy') {
    notices.push(
      'Lossy encoding reduces file size by discarding perceptual audio data and is not mathematically lossless.',
    );
  }

  if (!stream.isLosslessSource) {
    if (spec.mode === 'lossless') {
      notices.push(
        `Source track uses lossy ${stream.codecName.toUpperCase()}. Converting to ${spec.name} prevents further generation loss, but cannot restore frequencies removed when the source was encoded.`,
      );
    } else if (
      stream.bitrateBps &&
      preset.bitrateKbps &&
      preset.bitrateKbps * 1000 > stream.bitrateBps * 1.15
    ) {
      notices.push(
        `Source audio is ~${Math.round(stream.bitrateBps / 1000)} kbps ${stream.codecName.toUpperCase()}. Encoding at ${preset.shortLabel} minimizes extra re-encoding loss, though it cannot add fidelity absent from the source.`,
      );
    }
  }

  if (formatId === 'mp3') {
    if (stream.channels && stream.channels > 2) {
      notices.push(
        `MP3 supports at most 2 channels (stereo). Source ${stream.channels}-channel audio will be downmixed unless you choose Original, FLAC, WAV, or Opus.`,
      );
    }
    if (stream.sampleRate && stream.sampleRate > 48_000) {
      notices.push(
        `MP3 supports sample rates up to 48 kHz. Source ${Math.round(stream.sampleRate / 1000)} kHz audio will be resampled to 48 kHz unless you choose WAV, FLAC, or Original.`,
      );
    }
  }

  if (formatId === 'opus') {
    if (stream.channels && stream.channels > 2) {
      notices.push(
        `Opus encoding in this WASM build outputs up to 2 channels (stereo). Choose Original, FLAC, or WAV to preserve ${stream.channels}-channel surround audio.`,
      );
    }
    if (stream.sampleRate && stream.sampleRate !== 48_000) {
      notices.push(
        'Opus operates natively at 48 kHz; FFmpeg adapts sample rate cleanly per the Opus specification.',
      );
    }
  }

  return notices;
}

export function estimateOutputSizeBytes(
  stream: AudioStreamInfo | undefined,
  durationSec: number | null,
  formatId: OutputFormatId,
  qualityId: QualityOptionId,
): number | null {
  if (!stream || !durationSec || !Number.isFinite(durationSec) || durationSec <= 0) {
    return null;
  }

  const sampleRate = stream.sampleRate ?? 48_000;
  const channels = stream.channels ?? 2;

  if (formatId === 'original') {
    if (stream.bitrateBps && stream.bitrateBps > 0) {
      return Math.round((stream.bitrateBps / 8) * durationSec);
    }
    return null;
  }

  if (formatId === 'wav' || formatId === 'aiff') {
    let bytesPerSample = 2;
    if (qualityId === 'wav-24' || qualityId === 'aiff-24') bytesPerSample = 3;
    else if (qualityId === 'wav-32f') bytesPerSample = 4;
    else if (qualityId === 'wav-auto' || qualityId === 'aiff-auto') {
      if (stream.bitDepth === 8) bytesPerSample = 1;
      else if (stream.bitDepth === 24) bytesPerSample = 3;
      else if (stream.bitDepth === 32) bytesPerSample = 4;
      else if (!stream.isLosslessSource) bytesPerSample = 3; // 24-bit PCM default for decoded float codecs
    }
    return Math.round(sampleRate * channels * bytesPerSample * durationSec + 44);
  }

  if (formatId === 'flac') {
    const bitDepth = stream.bitDepth === 24 || !stream.isLosslessSource ? 24 : stream.bitDepth ?? 16;
    const rawPcmBytes = sampleRate * channels * (bitDepth / 8) * durationSec;
    // Rough average lossless compression factor ~0.55 for typical audio
    return Math.round(rawPcmBytes * 0.55);
  }

  const preset = getQualityPreset(formatId, qualityId);
  if (preset.bitrateKbps) {
    return Math.round(((preset.bitrateKbps * 1000) / 8) * durationSec);
  }

  return null;
}

export function inferWavEncoderCodec(
  stream: AudioStreamInfo | undefined,
  qualityId: QualityOptionId,
  bigEndian = false,
): string {
  if (qualityId === 'wav-16' || qualityId === 'aiff-16') {
    return bigEndian ? 'pcm_s16be' : 'pcm_s16le';
  }
  if (qualityId === 'wav-24' || qualityId === 'aiff-24') {
    return bigEndian ? 'pcm_s24be' : 'pcm_s24le';
  }
  if (qualityId === 'wav-32f') {
    return 'pcm_f32le';
  }

  // Auto mode: preserve source depth cleanly without unnecessary reduction
  if (!stream) {
    return bigEndian ? 'pcm_s16be' : 'pcm_s16le';
  }
  const fmt = (stream.sampleFmt ?? '').toLowerCase();
  const depth = stream.bitDepth;

  if (!bigEndian) {
    if (depth === 8 || fmt === 'u8' || fmt === 'u8p') return 'pcm_u8';
    if (depth === 16 || fmt === 's16' || fmt === 's16p') return 'pcm_s16le';
    if (depth === 24) return 'pcm_s24le';
    if (depth === 32 && (fmt === 's32' || fmt === 's32p')) return 'pcm_s32le';
    if (fmt === 'flt' || fmt === 'fltp') {
      // Lossy decoders output 32-bit float internally; 24-bit PCM preserves full precision and plays universally in browser audio tags
      return stream.isLosslessSource ? 'pcm_f32le' : 'pcm_s24le';
    }
    return 'pcm_s24le';
  }

  if (depth === 16 || fmt === 's16' || fmt === 's16p') return 'pcm_s16be';
  if (depth === 24 || fmt === 'flt' || fmt === 'fltp') return 'pcm_s24be';
  if (depth === 32 && (fmt === 's32' || fmt === 's32p')) return 'pcm_s32be';
  return 'pcm_s24be';
}
