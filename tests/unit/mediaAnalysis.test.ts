import { describe, expect, it } from 'vitest';
import { mapProbeToAnalysis, toSonoraError } from '../../src/services/mediaAnalysis';
import type { EngineCapabilities } from '../../src/types/media';

const caps: EngineCapabilities = {
  ffmpegVersion: '5.1.4',
  threadMode: 'single-thread',
  crossOriginIsolated: false,
  simdEnabled: true,
  encoders: ['libmp3lame', 'aac', 'flac', 'pcm_s16le', 'libvorbis', 'libopus'],
  decoders: ['aac', 'mp3', 'opus', 'flac'],
  demuxers: ['matroska', 'mp4'],
  muxers: ['mp3', 'wav', 'flac', 'ipod', 'adts', 'ogg', 'opus'],
  loadedAtMs: 50,
};

describe('mediaAnalysis', () => {
  it('maps multi-stream FFprobe output cleanly with audio-relative track indices', () => {
    const file = new File([new Uint8Array(1024)], 'multi.mkv');
    const analysis = mapProbeToAnalysis(
      file,
      { detectedContainer: 'Matroska', mimeGuess: 'video/x-matroska', isLikelyMedia: true },
      {
        format: {
          format_name: 'matroska,webm',
          format_long_name: 'Matroska / WebM',
          duration: '65.5',
          bit_rate: '2500000',
        },
        streams: [
          {
            index: 0,
            codec_type: 'video',
            codec_name: 'h264',
            width: 1920,
            height: 1080,
          },
          {
            index: 1,
            codec_type: 'audio',
            codec_name: 'aac',
            sample_rate: '48000',
            channels: 2,
            channel_layout: 'stereo',
            disposition: { default: 1 },
            tags: { language: 'eng', title: 'English Stereo' },
          },
          {
            index: 2,
            codec_type: 'audio',
            codec_name: 'flac',
            sample_rate: '96000',
            channels: 6,
            channel_layout: '5.1',
            bits_per_raw_sample: '24',
            disposition: { default: 0 },
            tags: { language: 'hin', title: 'Hindi Surround' },
          },
        ],
      },
      caps,
      12,
    );

    expect(analysis.hasAudio).toBe(true);
    expect(analysis.audioStreams).toHaveLength(2);
    expect(analysis.audioStreams[0]).toMatchObject({
      streamIndex: 1,
      audioIndex: 0,
      language: 'eng',
      isDefault: true,
      isLosslessSource: false,
    });
    expect(analysis.audioStreams[1]).toMatchObject({
      streamIndex: 2,
      audioIndex: 1,
      language: 'hin',
      sampleRate: 96000,
      channels: 6,
      bitDepth: 24,
      isLosslessSource: true,
    });
  });

  it('flags video-only streams as incompatible without audio', () => {
    const file = new File([new Uint8Array(256)], 'silent.mp4');
    const analysis = mapProbeToAnalysis(
      file,
      { detectedContainer: 'MP4', mimeGuess: 'video/mp4', isLikelyMedia: true },
      {
        format: { format_name: 'mp4', duration: '10' },
        streams: [{ index: 0, codec_type: 'video', codec_name: 'h264', width: 640, height: 360 }],
      },
      caps,
      5,
    );

    expect(analysis.hasAudio).toBe(false);
    expect(analysis.isCompatible).toBe(false);
  });

  it('classifies runtime errors accurately', () => {
    expect(toSonoraError(new Error('File is 0 bytes'), 'Err').code).toBe('EMPTY_FILE');
    expect(toSonoraError(new Error('Aborted due to out of memory'), 'Err').code).toBe('MEMORY_ERROR');
    expect(toSonoraError(new Error('Invalid data found when processing input'), 'Err').code).toBe('INVALID_MEDIA');
    expect(toSonoraError(new Error('Unable to inspect media container: empty header'), 'Err').code).toBe('INVALID_MEDIA');
    expect(toSonoraError(new Error('Processing was cancelled by user'), 'Err').code).toBe('CANCELLED');
  });
});
