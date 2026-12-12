import JSZip from 'jszip';
import type { ExtractionResult } from '../types/conversion';
import { deduplicateFileName } from '../utils/filenameUtils';
import { formatThroughputMBps } from '../utils/formatFileSize';

interface FileSystemWritableStreamLike {
  write: (data: Blob | ArrayBuffer | Uint8Array) => Promise<void>;
  close: () => Promise<void>;
}

interface FileSystemFileHandleLike {
  createWritable: () => Promise<FileSystemWritableStreamLike>;
}

interface WindowWithSavePicker extends Window {
  showSaveFilePicker?: (options?: {
    suggestedName?: string;
    types?: Array<{
      description?: string;
      accept: Record<string, string[]>;
    }>;
  }) => Promise<FileSystemFileHandleLike>;
}

export function supportsFileSystemSavePicker(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof (window as WindowWithSavePicker).showSaveFilePicker === 'function'
  );
}

/**
 * Triggers a genuine client-side file download from the in-memory Blob
 * without opening a new tab or uploading bytes over the network.
 */
export function triggerBrowserDownload(
  blob: Blob,
  fileName: string,
  existingObjectUrl?: string,
): { downloadInitMs: number } {
  const start = performance.now();
  const url = existingObjectUrl ?? URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = 'noopener noreferrer';
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);

  if (!existingObjectUrl) {
    // Allow browser download manager time to read the Blob URL before revoking
    window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
  }

  return { downloadInitMs: performance.now() - start };
}

/**
 * Streams the output Blob directly to the user's selected disk path via the
 * File System Access API and returns genuine observed disk-write throughput.
 */
export async function saveAudioDirectlyToDisk(
  result: ExtractionResult,
): Promise<{
  cancelled: boolean;
  writeMs: number;
  throughputMBps: number;
}> {
  const picker = (window as WindowWithSavePicker).showSaveFilePicker;
  if (!picker) {
    throw new Error('File System Access API is not available in this browser.');
  }

  let handle: FileSystemFileHandleLike;
  try {
    handle = await picker({
      suggestedName: result.outputFileName,
      types: [
        {
          description: `${result.outputExtension.toUpperCase()} Audio`,
          accept: {
            [result.outputMimeType || 'application/octet-stream']: [`.${result.outputExtension}`],
          },
        },
      ],
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return { cancelled: true, writeMs: 0, throughputMBps: 0 };
    }
    throw err;
  }

  const start = performance.now();
  const writable = await handle.createWritable();
  await writable.write(result.blob);
  await writable.close();
  const writeMs = performance.now() - start;
  const throughputMBps = formatThroughputMBps(result.blob.size, writeMs);

  return {
    cancelled: false,
    writeMs,
    throughputMBps,
  };
}

export async function downloadBatchAsZip(
  results: ExtractionResult[],
  onProgress?: (percent: number) => void,
): Promise<{ zipBlob: Blob; fileName: string; prepMs: number }> {
  const start = performance.now();
  const zip = new JSZip();
  const usedNames = new Set<string>();

  for (const item of results) {
    const safeName = deduplicateFileName(item.outputFileName, usedNames);
    const uncompressed = item.outputExtension === 'wav' || item.outputExtension === 'aiff';
    zip.file(safeName, item.blob, {
      compression: uncompressed ? 'DEFLATE' : 'STORE',
      compressionOptions: uncompressed ? { level: 1 } : undefined,
    });
  }

  const zipBlob = await zip.generateAsync(
    { type: 'blob' },
    (metadata) => {
      onProgress?.(Math.round(metadata.percent));
    },
  );

  const fileName = `sonora_extracted_${new Date().toISOString().slice(0, 10)}.zip`;
  triggerBrowserDownload(zipBlob, fileName);

  return {
    zipBlob,
    fileName,
    prepMs: performance.now() - start,
  };
}
