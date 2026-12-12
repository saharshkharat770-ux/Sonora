import { useCallback, useState } from 'react';
import type { BatchQueueItem, ExtractionSettings } from '../types/conversion';
import { getDefaultQualityForFormat } from '../utils/formatCapabilities';

export function createDefaultSettings(): ExtractionSettings {
  return {
    audioStreamIndex: 0,
    format: 'original',
    quality: getDefaultQualityForFormat('original'),
  };
}

export function useFileSelection() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [batchQueue, setBatchQueue] = useState<BatchQueueItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);

  const selectSingleFile = useCallback((file: File | null) => {
    setSelectedFile(file);
  }, []);

  const enqueueFiles = useCallback(
    (files: File[], settingsTemplate: ExtractionSettings) => {
      const items: BatchQueueItem[] = files.map((file, idx) => ({
        id: `batch_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
        file,
        status: 'queued',
        progress: 0,
        stage: 'idle',
        settings: { ...settingsTemplate },
      }));
      setBatchQueue((prev) => [...prev, ...items]);
      return items;
    },
    [],
  );

  const updateBatchItem = useCallback(
    (id: string, updater: (item: BatchQueueItem) => BatchQueueItem) => {
      setBatchQueue((prev) => prev.map((item) => (item.id === id ? updater(item) : item)));
    },
    [],
  );

  const removeBatchItem = useCallback((id: string) => {
    setBatchQueue((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target?.result?.objectUrl) {
        URL.revokeObjectURL(target.result.objectUrl);
      }
      return prev.filter((i) => i.id !== id);
    });
  }, []);

  const clearBatchQueue = useCallback(() => {
    setBatchQueue((prev) => {
      for (const item of prev) {
        if (item.result?.objectUrl) {
          URL.revokeObjectURL(item.result.objectUrl);
        }
      }
      return [];
    });
  }, []);

  return {
    selectedFile,
    setSelectedFile: selectSingleFile,
    batchQueue,
    setBatchQueue,
    enqueueFiles,
    updateBatchItem,
    removeBatchItem,
    clearBatchQueue,
    isDragging,
    setIsDragging,
  };
}
