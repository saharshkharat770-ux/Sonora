import { describe, expect, it } from 'vitest';
import {
  buildOutputFileName,
  createSafeMountFileName,
  deduplicateFileName,
  getFileExtension,
  sanitizeBaseName,
  stripFileExtension,
} from '../../src/utils/filenameUtils';

describe('filenameUtils', () => {
  it('handles missing, standard, and multiple-dot extensions', () => {
    expect(getFileExtension('movie.mkv')).toBe('mkv');
    expect(getFileExtension('archive.film.2026.MP4')).toBe('mp4');
    expect(getFileExtension('no_extension_file')).toBe('');
    expect(getFileExtension('.hidden')).toBe('');
    expect(stripFileExtension('movie.mkv')).toBe('movie');
    expect(stripFileExtension('no_extension_file')).toBe('no_extension_file');
  });

  it('sanitizes traversal, control characters, reserved names, and extreme lengths while preserving Unicode', () => {
    expect(sanitizeBaseName('../../etc/passwd.mkv')).toBe('passwd');
    expect(sanitizeBaseName('video<>:"|?*\u0000\u001f.mp4')).toBe('video_________');
    expect(sanitizeBaseName('Café 音楽 Concert #1 (4K).mkv')).toBe('Café 音楽 Concert #1 (4K)');
    expect(sanitizeBaseName('CON.mp4')).toBe('CON_audio');
    expect(sanitizeBaseName('...')).toBe('extracted_audio');

    const longName = `${'a'.repeat(240)}.mkv`;
    expect(sanitizeBaseName(longName).length).toBeLessThanOrEqual(160);
  });

  it('builds safe output filenames with optional multi-track suffixes', () => {
    expect(buildOutputFileName('movie.mkv', 'mp3')).toBe('movie.mp3');
    expect(buildOutputFileName('raw_video_no_ext', 'flac')).toBe('raw_video_no_ext.flac');
    expect(buildOutputFileName('Concert [HD].mkv', 'wav', 'track2')).toBe('Concert [HD]_track2.wav');
  });

  it('generates safe ASCII WORKERFS mount names', () => {
    expect(createSafeMountFileName('Café 音楽?.mkv', 'job-1')).toBe('input_job-1.mkv');
    expect(createSafeMountFileName('noext', 'job-2')).toBe('input_job-2.media');
  });

  it('deduplicates colliding filenames cleanly for batch ZIP exports', () => {
    const used = new Set<string>();
    expect(deduplicateFileName('song.mp3', used)).toBe('song.mp3');
    expect(deduplicateFileName('song.mp3', used)).toBe('song (2).mp3');
    expect(deduplicateFileName('song.mp3', used)).toBe('song (3).mp3');
  });
});
