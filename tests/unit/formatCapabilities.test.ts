import { describe, expect, it } from 'vitest';
import type { AudioStreamInfo, EngineCapabilities } from '../../src/types/media';
import {
  estimateOutputSizeBytes,
  getAvailableOutputFormats,
  getOriginalAudioCopyPlan,
  getQualityTransparencyNotices,
  inferWavEncoderCodec,
} from '../../src/utils/formatCapabilities';

const baseStream: AudioStreamInfo = {
  streamIndex: 1,
  audioIndex: 0,
  codecName: 'aac',
  codecLongName: 'AAC (Advanced Audio Coding)',
  sampleRate: 48000,
  channels: 2,
  channelLayout: 'stereo',
  sampleFmt: 'fltp',
  bitDepth: null,
  bitrateBps: 192_000,
  durationSec: 120,
  isDefault: true,
  isLosslessSource: false,
  decoderAvailable: true,
};

describe('formatCapabilities', () => {
  it('filters output formats strictly against active FFmpeg capabilities', () => {
    const partialCaps: EngineCapabilities = {
      ffmpegVersion: '5.1.4',
      threadMode: 'single-thread',
      crossOriginIsolated: false,
      simdEnabled: true,
      encoders: ['libmp3lame', 'pcm_s16le', 'flac'],
      decoders: ['aac', 'mp3'],
      demuxers: ['matroska', 'mp4'],
      muxers: ['mp3', 'wav', 'flac'],
      loadedAtMs: 100,
    };

    const available = getAvailableOutputFormats(partialCaps).map((f) => f.id);
    expect(available).toEqual(['original', 'mp3', 'wav', 'flac']);
    expect(available).not.toContain('opus');
    expect(available).not.toContain('ogg');
    expect(available).not.toContain('aiff');
  });

  it('selects accurate stream-copy containers and ADTS-to-ASC bitstream filters', () => {
    expect(getOriginalAudioCopyPlan(baseStream, 'matroska,webm')).toMatchObject({
      canStreamCopy: true,
      targetExtension: 'm4a',
      targetMuxer: 'ipod',
      bitstreamFilter: undefined,
    });

    expect(getOriginalAudioCopyPlan(baseStream, 'mpegts')).toMatchObject({
      canStreamCopy: true,
      targetExtension: 'm4a',
      targetMuxer: 'ipod',
      bitstreamFilter: 'aac_adtstoasc',
    });

    expect(getOriginalAudioCopyPlan({ ...baseStream, codecName: 'opus' }, 'webm')).toMatchObject({
      targetExtension: 'opus',
      targetMuxer: 'opus',
    });

    expect(getOriginalAudioCopyPlan({ ...baseStream, codecName: 'flac' }, 'matroska')).toMatchObject({
      targetExtension: 'flac',
      targetMuxer: 'flac',
    });

    expect(getOriginalAudioCopyPlan({ ...baseStream, codecName: 'dts' }, 'matroska')).toMatchObject({
      targetExtension: 'mka',
      targetMuxer: 'matroska',
    });
  });

  it('preserves source PCM bit depth without unnecessary downgrade', () => {
    expect(
      inferWavEncoderCodec({ ...baseStream, isLosslessSource: true, bitDepth: 16, sampleFmt: 's16' }, 'wav-auto'),
    ).toBe('pcm_s16le');
    expect(
      inferWavEncoderCodec({ ...baseStream, isLosslessSource: true, bitDepth: 24, sampleFmt: 's32' }, 'wav-auto'),
    ).toBe('pcm_s24le');
    expect(
      inferWavEncoderCodec({ ...baseStream, isLosslessSource: true, bitDepth: 32, sampleFmt: 'flt' }, 'wav-auto'),
    ).toBe('pcm_f32le');
    expect(inferWavEncoderCodec(baseStream, 'wav-auto', true)).toBe('pcm_s24be');
  });

  it('never claims lossy-to-lossless restores lost information and warns on channel/rate caps', () => {
    const flacNotices = getQualityTransparencyNotices(baseStream, 'flac', 'flac-5');
    expect(flacNotices.some((n) => n.includes('cannot restore'))).toBe(true);

    const surround96k: AudioStreamInfo = {
      ...baseStream,
      sampleRate: 96_000,
      channels: 6,
      channelLayout: '5.1',
    };
    const mp3Notices = getQualityTransparencyNotices(surround96k, 'mp3', 'mp3-320');
    expect(mp3Notices.some((n) => n.includes('at most 2 channels'))).toBe(true);
    expect(mp3Notices.some((n) => n.includes('up to 48 kHz'))).toBe(true);
  });

  it('estimates output sizes accurately for CBR and PCM formats', () => {
    const mp3Est = estimateOutputSizeBytes(baseStream, 100, 'mp3', 'mp3-320');
    expect(mp3Est).toBe(4_000_000);

    const wav16Est = estimateOutputSizeBytes(baseStream, 10, 'wav', 'wav-16');
    expect(wav16Est).toBe(48_000 * 2 * 2 * 10 + 44);
  });
});
