import type { ContainerMagicInfo } from '../types/media';

function readAscii(bytes: Uint8Array, offset: number, length: number): string {
  let out = '';
  const end = Math.min(bytes.length, offset + length);
  for (let i = offset; i < end; i++) {
    out += String.fromCharCode(bytes[i]);
  }
  return out;
}

function matchesBytes(bytes: Uint8Array, offset: number, pattern: number[]): boolean {
  if (bytes.length < offset + pattern.length) return false;
  for (let i = 0; i < pattern.length; i++) {
    if (bytes[offset + i] !== pattern[i]) return false;
  }
  return true;
}

function containsAscii(bytes: Uint8Array, needle: string, maxSearch = 256): boolean {
  const limit = Math.min(bytes.length, maxSearch);
  const text = readAscii(bytes, 0, limit).toLowerCase();
  return text.includes(needle.toLowerCase());
}

/**
 * Inspects the first bytes of a File without loading the full media into memory.
 * Enables container detection even when extensions are missing or non-standard.
 */
export async function inspectFileMagicBytes(file: File): Promise<ContainerMagicInfo> {
  if (file.size === 0) {
    return {
      detectedContainer: 'Empty File',
      mimeGuess: 'application/octet-stream',
      isLikelyMedia: false,
      notes: 'The selected file has 0 bytes.',
    };
  }

  const sliceSize = Math.min(file.size, 4096);
  const buffer = await file.slice(0, sliceSize).arrayBuffer();
  const bytes = new Uint8Array(buffer);

  // EBML: Matroska (.mkv) / WebM (.webm)
  if (matchesBytes(bytes, 0, [0x1a, 0x45, 0xdf, 0xa3])) {
    const isWebm = containsAscii(bytes, 'webm', 128);
    return {
      detectedContainer: isWebm ? 'WebM (EBML)' : 'Matroska (MKV / EBML)',
      mimeGuess: isWebm ? 'video/webm' : 'video/x-matroska',
      isLikelyMedia: true,
    };
  }

  // ISO BMFF: MP4, MOV, M4V, 3GP
  if (bytes.length >= 12 && readAscii(bytes, 4, 4) === 'ftyp') {
    const brand = readAscii(bytes, 8, 4).toLowerCase();
    if (brand.startsWith('qt')) {
      return {
        detectedContainer: 'QuickTime Movie (MOV)',
        mimeGuess: 'video/quicktime',
        isLikelyMedia: true,
      };
    }
    if (brand.startsWith('3gp') || brand.startsWith('3g2')) {
      return {
        detectedContainer: '3GPP Media (3GP)',
        mimeGuess: 'video/3gpp',
        isLikelyMedia: true,
      };
    }
    if (brand.startsWith('m4v')) {
      return {
        detectedContainer: 'MPEG-4 Video (M4V)',
        mimeGuess: 'video/x-m4v',
        isLikelyMedia: true,
      };
    }
    return {
      detectedContainer: 'MP4 / ISO Base Media',
      mimeGuess: 'video/mp4',
      isLikelyMedia: true,
    };
  }

  // RIFF: AVI or WAV
  if (bytes.length >= 12 && readAscii(bytes, 0, 4) === 'RIFF') {
    const form = readAscii(bytes, 8, 4);
    if (form === 'AVI ') {
      return {
        detectedContainer: 'AVI (RIFF)',
        mimeGuess: 'video/x-msvideo',
        isLikelyMedia: true,
      };
    }
    if (form === 'WAVE') {
      return {
        detectedContainer: 'WAV (RIFF Audio)',
        mimeGuess: 'audio/wav',
        isLikelyMedia: true,
      };
    }
  }

  // FLV
  if (matchesBytes(bytes, 0, [0x46, 0x4c, 0x56, 0x01])) {
    return {
      detectedContainer: 'Flash Video (FLV)',
      mimeGuess: 'video/x-flv',
      isLikelyMedia: true,
    };
  }

  // ASF / WMV / WMA GUID: 30 26 B2 75 8E 66 CF 11 A6 D9 00 AA 00 62 CE 6C
  if (matchesBytes(bytes, 0, [0x30, 0x26, 0xb2, 0x75, 0x8e, 0x66, 0xcf, 0x11])) {
    return {
      detectedContainer: 'ASF / WMV Container',
      mimeGuess: 'video/x-ms-wmv',
      isLikelyMedia: true,
    };
  }

  // Ogg / OGV
  if (readAscii(bytes, 0, 4) === 'OggS') {
    return {
      detectedContainer: 'Ogg Media (OGV / OGG)',
      mimeGuess: 'video/ogg',
      isLikelyMedia: true,
    };
  }

  // MPEG-PS / VOB (Pack header 00 00 01 BA or sequence header 00 00 01 B3)
  if (
    matchesBytes(bytes, 0, [0x00, 0x00, 0x01, 0xba]) ||
    matchesBytes(bytes, 0, [0x00, 0x00, 0x01, 0xb3])
  ) {
    return {
      detectedContainer: 'MPEG Program Stream (MPG / VOB)',
      mimeGuess: 'video/mpeg',
      isLikelyMedia: true,
    };
  }

  // MPEG-TS (188-byte packet sync 0x47)
  if (
    bytes.length >= 377 &&
    bytes[0] === 0x47 &&
    bytes[188] === 0x47 &&
    bytes[376] === 0x47
  ) {
    return {
      detectedContainer: 'MPEG Transport Stream (TS / MTS)',
      mimeGuess: 'video/mp2t',
      isLikelyMedia: true,
    };
  }

  // BDAV MPEG-2 Transport Stream (M2TS: 4-byte TP_extra_header + 188-byte packet -> stride 192)
  if (
    bytes.length >= 389 &&
    bytes[4] === 0x47 &&
    bytes[196] === 0x47 &&
    bytes[388] === 0x47
  ) {
    return {
      detectedContainer: 'Blu-ray MPEG-2 TS (M2TS)',
      mimeGuess: 'video/mp2t',
      isLikelyMedia: true,
    };
  }

  // Raw FLAC / ID3 / ADTS / AIFF
  if (readAscii(bytes, 0, 4) === 'fLaC') {
    return { detectedContainer: 'FLAC Audio', mimeGuess: 'audio/flac', isLikelyMedia: true };
  }
  if (readAscii(bytes, 0, 4) === 'FORM' && readAscii(bytes, 8, 4) === 'AIFF') {
    return { detectedContainer: 'AIFF Audio', mimeGuess: 'audio/aiff', isLikelyMedia: true };
  }
  if (readAscii(bytes, 0, 3) === 'ID3') {
    return { detectedContainer: 'MP3 / ID3 Stream', mimeGuess: 'audio/mpeg', isLikelyMedia: true };
  }

  // DV DIF header check: section type 000 + arbitrary sequence, byte 3 often 0x3F / 0xBF etc.; defer cleanly to FFprobe
  return {
    detectedContainer: 'Unknown / Headerless Stream (Probing with FFmpeg)',
    mimeGuess: file.type || 'application/octet-stream',
    isLikelyMedia: true,
    notes: 'Signature did not match common headers; probing container content directly.',
  };
}

export function getLargeFileMemoryWarning(fileSizeBytes: number): string | null {
  const ONE_POINT_FIVE_GB = 1.5 * 1024 * 1024 * 1024;
  const EIGHT_HUNDRED_MB = 800 * 1024 * 1024;
  if (fileSizeBytes >= ONE_POINT_FIVE_GB) {
    return 'Large file (>1.5 GB): Browser WebAssembly uses a 32-bit address space (~2–4 GB cap). Stream Copy and compressed outputs (MP3/M4A/Opus) work best; long uncompressed WAV exports may exceed browser tab memory.';
  }
  if (fileSizeBytes >= EIGHT_HUNDRED_MB) {
    return 'Substantial file (>800 MB): Input is streamed directly from disk via WORKERFS without full RAM duplication, though large uncompressed WAV/AIFF outputs still buffer in browser memory.';
  }
  return null;
}
