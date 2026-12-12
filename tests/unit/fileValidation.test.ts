import { describe, expect, it } from 'vitest';
import {
  getLargeFileMemoryWarning,
  inspectFileMagicBytes,
} from '../../src/utils/fileValidation';

function makeBinaryFile(bytes: number[], name = 'sample.bin'): File {
  return new File([new Uint8Array(bytes)], name, { type: 'application/octet-stream' });
}

describe('fileValidation', () => {
  it('detects empty files immediately', async () => {
    const empty = new File([], 'empty.mp4');
    const info = await inspectFileMagicBytes(empty);
    expect(info.isLikelyMedia).toBe(false);
    expect(info.detectedContainer).toBe('Empty File');
  });

  it('identifies MKV vs WebM EBML signatures regardless of extension', async () => {
    const mkvBytes = [0x1a, 0x45, 0xdf, 0xa3, 0x93, 0x42, 0x82, 0x88, ...Array.from('matroska').map((c) => c.charCodeAt(0))];
    const mkvInfo = await inspectFileMagicBytes(makeBinaryFile(mkvBytes, 'unknown_file'));
    expect(mkvInfo.isLikelyMedia).toBe(true);
    expect(mkvInfo.detectedContainer).toContain('Matroska');

    const webmBytes = [0x1a, 0x45, 0xdf, 0xa3, 0x93, 0x42, 0x82, 0x84, ...Array.from('webm').map((c) => c.charCodeAt(0))];
    const webmInfo = await inspectFileMagicBytes(makeBinaryFile(webmBytes, 'noext'));
    expect(webmInfo.detectedContainer).toContain('WebM');
  });

  it('identifies MP4, MOV, 3GP, AVI, FLV, WMV, OGV, MPEG-PS, MPEG-TS, and M2TS', async () => {
    const mp4 = makeBinaryFile([0, 0, 0, 24, ...Array.from('ftypisom').map((c) => c.charCodeAt(0)), 0, 0, 0, 0]);
    expect((await inspectFileMagicBytes(mp4)).detectedContainer).toContain('MP4');

    const mov = makeBinaryFile([0, 0, 0, 20, ...Array.from('ftypqt  ').map((c) => c.charCodeAt(0)), 0, 0, 0, 0]);
    expect((await inspectFileMagicBytes(mov)).detectedContainer).toContain('MOV');

    const gp3 = makeBinaryFile([0, 0, 0, 20, ...Array.from('ftyp3gp5').map((c) => c.charCodeAt(0)), 0, 0, 0, 0]);
    expect((await inspectFileMagicBytes(gp3)).detectedContainer).toContain('3GP');

    const avi = makeBinaryFile([...Array.from('RIFF').map((c) => c.charCodeAt(0)), 0, 0, 0, 0, ...Array.from('AVI ').map((c) => c.charCodeAt(0))]);
    expect((await inspectFileMagicBytes(avi)).detectedContainer).toContain('AVI');

    const flv = makeBinaryFile([0x46, 0x4c, 0x56, 0x01, 5, 0, 0, 0, 9]);
    expect((await inspectFileMagicBytes(flv)).detectedContainer).toContain('FLV');

    const asf = makeBinaryFile([0x30, 0x26, 0xb2, 0x75, 0x8e, 0x66, 0xcf, 0x11, 0, 0]);
    expect((await inspectFileMagicBytes(asf)).detectedContainer).toContain('ASF');

    const ogg = makeBinaryFile([...Array.from('OggS').map((c) => c.charCodeAt(0)), 0, 2]);
    expect((await inspectFileMagicBytes(ogg)).detectedContainer).toContain('Ogg');

    const mpegPs = makeBinaryFile([0x00, 0x00, 0x01, 0xba, 0x44, 0x00, 0x04]);
    expect((await inspectFileMagicBytes(mpegPs)).detectedContainer).toContain('MPEG Program Stream');

    const tsBytes = new Array(400).fill(0);
    tsBytes[0] = 0x47;
    tsBytes[188] = 0x47;
    tsBytes[376] = 0x47;
    expect((await inspectFileMagicBytes(makeBinaryFile(tsBytes))).detectedContainer).toContain('MPEG Transport Stream');

    const m2tsBytes = new Array(400).fill(0);
    m2tsBytes[4] = 0x47;
    m2tsBytes[196] = 0x47;
    m2tsBytes[388] = 0x47;
    expect((await inspectFileMagicBytes(makeBinaryFile(m2tsBytes))).detectedContainer).toContain('M2TS');
  });

  it('returns transparent memory advisories for large files', () => {
    expect(getLargeFileMemoryWarning(50 * 1024 * 1024)).toBeNull();
    expect(getLargeFileMemoryWarning(900 * 1024 * 1024)).toContain('WORKERFS');
    expect(getLargeFileMemoryWarning(1.8 * 1024 * 1024 * 1024)).toContain('32-bit');
  });
});
