import { describe, expect, it, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from '../../src/App';
import type { EngineCapabilities, MediaAnalysisResult } from '../../src/types/media';
import type { ExtractionResult } from '../../src/types/conversion';

const mockCaps: EngineCapabilities = {
  ffmpegVersion: '5.1.4',
  threadMode: 'single-thread',
  crossOriginIsolated: false,
  simdEnabled: true,
  encoders: ['libmp3lame', 'pcm_s16le', 'flac', 'aac', 'libvorbis', 'libopus'],
  decoders: ['aac', 'mp3', 'opus', 'flac'],
  demuxers: ['matroska', 'mp4'],
  muxers: ['mp3', 'wav', 'flac', 'ipod', 'adts', 'ogg', 'opus', 'aiff'],
  loadedAtMs: 80,
};

const mockAnalysis: MediaAnalysisResult = {
  fileName: 'movie.mkv',
  fileSizeBytes: 5_242_880,
  extension: 'mkv',
  magicInfo: {
    detectedContainer: 'Matroska (MKV / EBML)',
    mimeGuess: 'video/x-matroska',
    isLikelyMedia: true,
  },
  containerFormatName: 'matroska,webm',
  containerFormatLongName: 'Matroska / WebM',
  durationSec: 42,
  overallBitrateBps: 1_000_000,
  videoStreams: [
    { streamIndex: 0, codecName: 'h264', codecLongName: 'H.264', width: 1920, height: 1080, bitrateBps: null },
  ],
  audioStreams: [
    {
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
      durationSec: 42,
      language: 'eng',
      isDefault: true,
      isLosslessSource: false,
      decoderAvailable: true,
    },
    {
      streamIndex: 2,
      audioIndex: 1,
      codecName: 'opus',
      codecLongName: 'Opus',
      sampleRate: 48000,
      channels: 2,
      channelLayout: 'stereo',
      sampleFmt: 'fltp',
      bitDepth: null,
      bitrateBps: 128000,
      durationSec: 42,
      language: 'hin',
      isDefault: false,
      isLosslessSource: false,
      decoderAvailable: true,
    },
  ],
  hasAudio: true,
  isCompatible: true,
  compatibilityMessage: 'Ready — detected 2 audio tracks.',
  warnings: [],
  analysisTimeMs: 25,
  metadataTags: {},
};

const mockExtractResult: ExtractionResult = {
  id: 'ext_test_1',
  sourceFileName: 'movie.mkv',
  outputFileName: 'movie_track2.mp3',
  outputMimeType: 'audio/mpeg',
  outputFormat: 'mp3',
  outputExtension: 'mp3',
  qualityLabel: '320 kbps CBR',
  processingMode: 'lossy',
  processingMethodLabel: 'Mode C: High-Quality Lossy Conversion',
  sourceAudioCodec: 'opus',
  sourceBitrateBps: 128000,
  blob: new Blob([new Uint8Array([0xff, 0xfb, 0x90, 0x00])], { type: 'audio/mpeg' }),
  objectUrl: 'blob:mock-mp3',
  validation: {
    valid: true,
    fileExists: true,
    nonZeroSize: true,
    outputSizeBytes: 1_680_000,
    detectedFormat: 'MP2/3 (MPEG audio layer 3)',
    audioStreamCount: 1,
    outputCodec: 'mp3',
    outputCodecLongName: 'MP3 (MPEG audio layer 3)',
    sampleRate: 48000,
    channels: 2,
    channelLayout: 'stereo',
    bitDepth: null,
    bitrateBps: 320000,
    durationSec: 42,
    durationDeltaSec: 0,
    decodableVerified: true,
    validationNotes: ['Full stream decode check passed with zero decoder errors.'],
  },
  telemetry: {
    engineInitMs: 0,
    analysisMs: 25,
    mountMs: 1,
    processingMs: 140,
    validationMs: 12,
    workerReadMs: 2,
    blobPrepMs: 1,
    totalPipelineMs: 181,
    inputSizeBytes: 5_242_880,
    outputSizeBytes: 1_680_000,
    inputThroughputMBps: 35.7,
    outputThroughputMBps: 11.4,
    realtimeFactor: 300,
    threadMode: 'single-thread',
    processingMode: 'lossy',
    usedReadAheadCache: true,
  },
  completedAtIso: '2026-12-12T12:00:00.000Z',
  ffmpegCommandSummary: 'ffmpeg -i movie.mkv ...',
};

const serviceMocks = vi.hoisted(() => ({
  loaded: false,
  ensureLoaded: vi.fn(),
  analyzeMediaFile: vi.fn(),
  runAudioExtraction: vi.fn(),
  triggerBrowserDownload: vi.fn(() => ({ downloadInitMs: 1 })),
  cancelActiveJob: vi.fn(),
}));

vi.mock('../../src/services/ffmpegService', () => ({
  ffmpegService: {
    isLoaded: () => serviceMocks.loaded,
    getCapabilities: () => (serviceMocks.loaded ? mockCaps : null),
    ensureLoaded: async () => {
      serviceMocks.loaded = true;
      return serviceMocks.ensureLoaded();
    },
    onProgress: () => () => undefined,
    onLog: () => () => undefined,
    cancelActiveJob: serviceMocks.cancelActiveJob,
  },
}));

vi.mock('../../src/services/mediaAnalysis', async () => {
  const actual = await vi.importActual<typeof import('../../src/services/mediaAnalysis')>(
    '../../src/services/mediaAnalysis',
  );
  return {
    ...actual,
    analyzeMediaFile: serviceMocks.analyzeMediaFile,
  };
});

vi.mock('../../src/services/audioExtraction', async () => {
  const actual = await vi.importActual<typeof import('../../src/services/audioExtraction')>(
    '../../src/services/audioExtraction',
  );
  return {
    ...actual,
    runAudioExtraction: serviceMocks.runAudioExtraction,
  };
});

vi.mock('../../src/services/downloadService', async () => {
  const actual = await vi.importActual<typeof import('../../src/services/downloadService')>(
    '../../src/services/downloadService',
  );
  return {
    ...actual,
    triggerBrowserDownload: serviceMocks.triggerBrowserDownload,
  };
});

describe('SONORA App workflow integration', () => {
  beforeEach(() => {
    serviceMocks.loaded = false;
    serviceMocks.ensureLoaded.mockReset().mockResolvedValue(mockCaps);
    serviceMocks.analyzeMediaFile.mockReset().mockResolvedValue(mockAnalysis);
    serviceMocks.runAudioExtraction.mockReset().mockResolvedValue(mockExtractResult);
    serviceMocks.triggerBrowserDownload.mockClear();
  });

  it('completes select -> analyze -> pick track 2 -> select MP3 -> extract -> preview -> download -> reset', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByText(/Your Videos\. Their Sound\./i)).toBeInTheDocument();
    const input = screen.getByTestId('video-file-input') as HTMLInputElement;
    const mkvFile = new File([new Uint8Array(1024)], 'movie.mkv', { type: 'video/x-matroska' });

    await user.upload(input, mkvFile);

    await waitFor(() => {
      expect(screen.getByTestId('audio-track-selector')).toBeInTheDocument();
    });

    expect(screen.getByTestId('selected-file-name')).toHaveTextContent('movie.mkv');
    await user.click(screen.getByTestId('track-option-1'));
    await user.click(screen.getByTestId('format-option-mp3'));
    expect(screen.getByTestId('estimated-output-size')).toBeInTheDocument();

    await user.click(screen.getByTestId('extract-audio-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('completion-panel')).toBeInTheDocument();
    });

    expect(screen.getByText('Your audio is ready.')).toBeInTheDocument();
    expect(screen.getByTestId('audio-preview-player')).toBeInTheDocument();

    await user.click(screen.getByTestId('download-audio-btn'));
    expect(serviceMocks.triggerBrowserDownload).toHaveBeenCalledTimes(1);

    await user.click(screen.getByTestId('convert-another-btn'));
    expect(screen.getByTestId('upload-dropzone')).toBeInTheDocument();
  });

  it('displays clear recoverable error state when analysis fails on corrupted media', async () => {
    const user = userEvent.setup();
    serviceMocks.analyzeMediaFile.mockRejectedValueOnce(
      new Error('Invalid data found when processing input'),
    );

    render(<App />);
    const input = screen.getByTestId('video-file-input') as HTMLInputElement;
    const badFile = new File([new Uint8Array([1, 2, 3, 4])], 'broken.mp4');

    await user.upload(input, badFile);

    await waitFor(() => {
      expect(screen.getByTestId('extraction-error-banner')).toBeInTheDocument();
    });
    expect(screen.getByText(/Unreadable or Corrupted Media File/i)).toBeInTheDocument();
    expect(screen.queryByTestId('completion-panel')).not.toBeInTheDocument();
  });
});
