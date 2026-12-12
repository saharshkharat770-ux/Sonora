const FORBIDDEN_FS_CHARS = /[<>:"/\\|?*]/g;
const WINDOWS_RESERVED_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;

function stripControlChars(input: string): string {
  let out = '';
  for (let i = 0; i < input.length; i++) {
    const code = input.charCodeAt(i);
    out += code <= 0x1f || code === 0x7f ? '_' : input[i];
  }
  return out;
}

export function getFileExtension(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? fileName;
  const lastDot = base.lastIndexOf('.');
  if (lastDot <= 0 || lastDot === base.length - 1) {
    return '';
  }
  return base.slice(lastDot + 1).toLowerCase();
}

export function stripFileExtension(fileName: string): string {
  const base = fileName.split(/[\\/]/).pop() ?? fileName;
  const lastDot = base.lastIndexOf('.');
  if (lastDot <= 0) {
    return base;
  }
  return base.slice(0, lastDot);
}

/**
 * Sanitizes a user-supplied filename for safe local download and display,
 * stripping traversal sequences, control characters, and OS-forbidden symbols
 * while preserving Unicode letters, spaces, and readable naming.
 */
export function sanitizeBaseName(rawName: string): string {
  const stripped = stripControlChars(stripFileExtension(rawName))
    .replace(/\.\.+/g, '.')
    .replace(FORBIDDEN_FS_CHARS, '_')
    .replace(/[\s.]+$/g, '')
    .replace(/^[\s.]+/g, '')
    .trim();

  let safe = stripped.length > 0 ? stripped : 'extracted_audio';
  if (WINDOWS_RESERVED_NAMES.test(safe)) {
    safe = `${safe}_audio`;
  }
  if (safe.length > 160) {
    safe = safe.slice(0, 160).replace(/[\s.]+$/g, '');
  }
  return safe || 'extracted_audio';
}

/**
 * Generates an ASCII-only virtual filesystem mount name so Emscripten WORKERFS
 * never chokes on Unicode, spaces, symbols, path separators, or extreme lengths.
 */
export function createSafeMountFileName(originalName: string, jobId: string): string {
  const ext = getFileExtension(originalName).replace(/[^a-z0-9]/g, '').slice(0, 10);
  const safeId = jobId.replace(/[^a-zA-Z0-9_-]/g, '');
  return ext ? `input_${safeId}.${ext}` : `input_${safeId}.media`;
}

export function buildOutputFileName(
  sourceFileName: string,
  targetExtension: string,
  trackSuffix?: string,
): string {
  const cleanBase = sanitizeBaseName(sourceFileName);
  const cleanExt = targetExtension.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'audio';
  const suffix = trackSuffix ? `_${trackSuffix.replace(/[^a-z0-9_-]/gi, '')}` : '';
  return `${cleanBase}${suffix}.${cleanExt}`;
}

export function deduplicateFileName(desiredName: string, existingNames: Set<string>): string {
  if (!existingNames.has(desiredName)) {
    existingNames.add(desiredName);
    return desiredName;
  }
  const ext = getFileExtension(desiredName);
  const base = stripFileExtension(desiredName);
  let counter = 2;
  while (counter < 10_000) {
    const candidate = ext ? `${base} (${counter}).${ext}` : `${base} (${counter})`;
    if (!existingNames.has(candidate)) {
      existingNames.add(candidate);
      return candidate;
    }
    counter += 1;
  }
  const fallback = ext ? `${base}_${Date.now()}.${ext}` : `${base}_${Date.now()}`;
  existingNames.add(fallback);
  return fallback;
}
