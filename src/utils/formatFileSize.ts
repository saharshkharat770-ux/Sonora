const KB = 1024;
const MB = 1024 * KB;
const GB = 1024 * MB;

export function formatFileSize(bytes: number | null | undefined, decimals = 2): string {
  if (bytes === null || bytes === undefined || !Number.isFinite(bytes) || bytes < 0) {
    return 'Unknown';
  }
  if (bytes === 0) return '0 B';
  if (bytes < KB) return `${bytes} B`;
  if (bytes < MB) return `${(bytes / KB).toFixed(1)} KB`;
  if (bytes < GB) return `${(bytes / MB).toFixed(decimals)} MB`;
  return `${(bytes / GB).toFixed(decimals)} GB`;
}

export function formatThroughputMBps(bytes: number, durationMs: number): number {
  if (!Number.isFinite(bytes) || !Number.isFinite(durationMs) || bytes <= 0 || durationMs <= 0) {
    return 0;
  }
  const megabytes = bytes / MB;
  const seconds = durationMs / 1000;
  return megabytes / seconds;
}

export function formatSpeedLabel(mbPerSec: number | null | undefined): string {
  if (mbPerSec === null || mbPerSec === undefined || !Number.isFinite(mbPerSec) || mbPerSec <= 0) {
    return '—';
  }
  if (mbPerSec >= 1000) {
    return `${(mbPerSec / 1024).toFixed(2)} GB/s`;
  }
  return `${mbPerSec.toFixed(mbPerSec >= 100 ? 0 : 1)} MB/s`;
}

export function formatBitrate(bps: number | null | undefined): string {
  if (bps === null || bps === undefined || !Number.isFinite(bps) || bps <= 0) {
    return 'Variable / Unknown';
  }
  if (bps >= 1_000_000) {
    return `${(bps / 1_000_000).toFixed(2)} Mbps`;
  }
  return `${Math.round(bps / 1000)} kbps`;
}

export function formatSampleRate(hz: number | null | undefined): string {
  if (hz === null || hz === undefined || !Number.isFinite(hz) || hz <= 0) {
    return 'Unknown';
  }
  const khz = hz / 1000;
  return Number.isInteger(khz) ? `${khz} kHz` : `${khz.toFixed(2).replace(/\.?0+$/, '')} kHz`;
}

export function formatChannels(channels: number | null | undefined, layout?: string): string {
  if (!channels || !Number.isFinite(channels)) {
    return 'Unknown';
  }
  if (channels === 1) return 'Mono (1 ch)';
  if (channels === 2) return 'Stereo (2 ch)';
  if (channels === 3) return layout ? `2.1 (${layout})` : '3 ch';
  if (channels === 6) return '5.1 Surround (6 ch)';
  if (channels === 8) return '7.1 Surround (8 ch)';
  return layout ? `${channels} ch (${layout})` : `${channels} ch`;
}
