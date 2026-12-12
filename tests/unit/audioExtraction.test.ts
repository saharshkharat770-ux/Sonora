import { describe, expect, it } from 'vitest';
import type { AudioStreamInfo, MediaAnalysisResult } from '../../src/types/media';
import { buildExtractionPlan } from '../../src/services/audioExtraction';

const mkvAnalysis: MediaAnalysisResult = {
  fileName: 'concert.mkv',
  fileSizeBytes: 10_000_000,
  extension: 'mkv',
  magicInfo: {
    detectedContainer: 'Matroska (MKV / EBML)',
    mimeGuess: 'video/x-matroska',
    isLikelyMedia: true,
  },
  containerFormatName: 'matroska,webm',
  containerFormatLongName: 'Matroska / WebM',
  durationSec: 120,
  overallBitrateBps: 1_500_000,
  videoStreams: [{ streamIndex: 0, codecName: 'h264', codecLongName: 'H.264', width: 1920, height: 1080, bitrateBps: null }],
  audioStreams: [],
  hasAudio: true,
  isCompatible: true,
  compatibilityMessage: 'Ready',
  warnings: [],
  analysisTimeMs: 15,
  metadataTags: {},
};

const track0: AudioStreamInfo = {
  streamIndex: 1,
  audioIndex: 0,
  codecName: 'aac',
  codecLongName: 'AAC',
  sampleRate: 48000,
  channels: 2,
  channelLayout: 'stereo',
  sampleFmt: 'fltp',
  bitDepth: null,
  bitrateBps: 192000,
  durationSec: 120,
  isDefault: true,
  isLosslessSource: false,
  decoderAvailable: true,
};

const track1: AudioStreamInfo = {
  ...track0,
  streamIndex: 2,
  audioIndex: 1,
  codecName: 'flac',
  sampleFmt: 's32',
  bitDepth: 24,
  sampleRate: 96000,
  channels: 6,
  channelLayout: '5.1',
  isLosslessSource: true,
  isDefault: false,
};

describe('audioExtraction command planner', () => {
  it('constructs Mode A stream copy without re-encoding or video decoding', () => {
    const plan = buildExtractionPlan(
      { ...mkvAnalysis, audioStreams: [track0] },
      { audioStreamIndex: 0, format: 'original', quality: 'copy' },
      track0,
    );

    expect(plan.processingMode).toBe('stream-copy');
    expect(plan.outputFileName).toBe('concert.m4a');
    expect(plan.ffmpegArgs).toContain('-vn');
    expect(plan.ffmpegArgs).toContain('-c:a');
    expect(plan.ffmpegArgs).toContain('copy');
    expect(plan.ffmpegArgs).not.toContain('-af');
    expect(plan.ffmpegArgs).not.toContain('-ar');
  });

  it('constructs MKV to MP3 320 kbps with libmp3lame and zero audio-altering filters', () => {
    const plan = buildExtractionPlan(
      { ...mkvAnalysis, audioStreams: [track0, track1] },
      { audioStreamIndex: 1, format: 'mp3', quality: 'mp3-320' },
      track1,
    );

    expect(plan.processingMode).toBe('lossy');
    expect(plan.outputFileName).toBe('concert_track2.mp3');
    expect(plan.ffmpegArgs).toEqual([
      '-v',
      'warning',
      '-i',
      '__INPUT__',
      '-map',
      '0:a:1',
      '-vn',
      '-sn',
      '-dn',
      '-map_metadata',
      '0',
      '-c:a',
      'libmp3lame',
      '-b:a',
      '320k',
      '-write_xing',
      '1',
      '-id3v2_version',
      '3',
      '-f',
      'mp3',
      '__OUTPUT__',
    ]);
  });

  it('preserves 24-bit source precision for WAV and FLAC Mode B outputs', () => {
    const wavPlan = buildExtractionPlan(
      { ...mkvAnalysis, audioStreams: [track1] },
      { audioStreamIndex: 0, format: 'wav', quality: 'wav-auto' },
      track1,
    );
    expect(wavPlan.processingMode).toBe('lossless');
    expect(wavPlan.ffmpegArgs).toContain('pcm_s24le');
    expect(wavPlan.ffmpegArgs).not.toContain('-ar');
    expect(wavPlan.ffmpegArgs).not.toContain('-ac');

    const flacPlan = buildExtractionPlan(
      { ...mkvAnalysis, audioStreams: [track1] },
      { audioStreamIndex: 0, format: 'flac', quality: 'flac-8' },
      track1,
    );
    expect(flacPlan.ffmpegArgs).toContain('flac');
    expect(flacPlan.ffmpegArgs).toContain('8');
  });

  it('constructs valid M4A, AAC, OGG, OPUS, and AIFF commands', () => {
    const m4a = buildExtractionPlan(
      { ...mkvAnalysis, audioStreams: [track0] },
      { audioStreamIndex: 0, format: 'm4a', quality: 'aac-256' },
      track0,
    );
    expect(m4a.ffmpegArgs).toContain('ipod');
    expect(m4a.ffmpegArgs).toContain('256k');

    const aac = buildExtractionPlan(
      { ...mkvAnalysis, audioStreams: [track0] },
      { audioStreamIndex: 0, format: 'aac', quality: 'aac-192' },
      track0,
    );
    expect(aac.ffmpegArgs).toContain('adts');

    const ogg = buildExtractionPlan(
      { ...mkvAnalysis, audioStreams: [track0] },
      { audioStreamIndex: 0, format: 'ogg', quality: 'ogg-q8' },
      track0,
    );
    expect(ogg.ffmpegArgs).toContain('libvorbis');

    const opus = buildExtractionPlan(
      { ...mkvAnalysis, audioStreams: [track0] },
      { audioStreamIndex: 0, format: 'opus', quality: 'opus-192' },
      track0,
    );
    expect(opus.ffmpegArgs).toContain('opus');
    expect(opus.ffmpegArgs).toContain('-strict');

    const aiff = buildExtractionPlan(
      { ...mkvAnalysis, audioStreams: [track1] },
      { audioStreamIndex: 0, format: 'aiff', quality: 'aiff-24' },
      track1,
    );
    expect(aiff.ffmpegArgs).toContain('pcm_s24be');
    expect(aiff.ffmpegArgs).toContain('aiff');
  });
});
