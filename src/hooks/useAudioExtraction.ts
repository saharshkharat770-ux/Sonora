import { useCallback, useEffect, useRef, useState } from 'react';
import type { MediaAnalysisResult } from '../types/media';
import type {
  ExtractionResult,
  ExtractionSettings,
  ExtractionStage,
  OutputFormatId,
  QualityOptionId,
  SessionHistoryItem,
  SonoraError,
} from '../types/conversion';
import { ffmpegService } from '../services/ffmpegService';
import { analyzeMediaFile, toSonoraError } from '../services/mediaAnalysis';
import { runAudioExtraction } from '../services/audioExtraction';
import {
  downloadBatchAsZip,
  saveAudioDirectlyToDisk,
  triggerBrowserDownload,
} from '../services/downloadService';
import { getDefaultQualityForFormat } from '../utils/formatCapabilities';
import { createDefaultSettings, useFileSelection } from './useFileSelection';
import { useFFmpeg } from './useFFmpeg';

const MAX_HISTORY_ITEMS = 25;

export function useAudioExtraction() {
  const { loadState, capabilities, engineError, ensureEngine, syncFromService } = useFFmpeg();
  const {
    selectedFile,
    setSelectedFile,
    batchQueue,
    enqueueFiles,
    updateBatchItem,
    removeBatchItem,
    clearBatchQueue,
    isDragging,
    setIsDragging,
  } = useFileSelection();

  const [analysis, setAnalysis] = useState<MediaAnalysisResult | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [settings, setSettings] = useState<ExtractionSettings>(createDefaultSettings);
  const [stage, setStage] = useState<ExtractionStage>('idle');
  const [progress, setProgress] = useState(0);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [result, setResult] = useState<ExtractionResult | null>(null);
  const [error, setError] = useState<SonoraError | null>(null);
  const [sessionHistory, setSessionHistory] = useState<SessionHistoryItem[]>([]);
  const [isBatchRunning, setIsBatchRunning] = useState(false);
  const [batchCancelled, setBatchCancelled] = useState(false);

  const activeSessionTokenRef = useRef(0);
  const isExtractingRef = useRef(false);
  const batchCancelRef = useRef(false);
  const currentResultUrlRef = useRef<string | null>(null);
  const activeBatchItemIdRef = useRef<string | null>(null);

  const revokeActiveResultUrl = useCallback(() => {
    if (currentResultUrlRef.current) {
      URL.revokeObjectURL(currentResultUrlRef.current);
      currentResultUrlRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      revokeActiveResultUrl();
    };
  }, [revokeActiveResultUrl]);

  useEffect(() => {
    const unsub = ffmpegService.onProgress((evt) => {
      setProgress(evt.progress);
      setElapsedMs(evt.elapsedMs);
      const batchId = activeBatchItemIdRef.current;
      if (batchId) {
        updateBatchItem(batchId, (curr) => ({ ...curr, progress: evt.progress }));
      }
    });
    return unsub;
  }, [updateBatchItem]);

  const recordHistory = useCallback((res: ExtractionResult) => {
    const entry: SessionHistoryItem = {
      id: res.id,
      sourceFileName: res.sourceFileName,
      outputFileName: res.outputFileName,
      outputFormat: res.outputFormat,
      processingMode: res.processingMode,
      inputSizeBytes: res.telemetry.inputSizeBytes,
      outputSizeBytes: res.telemetry.outputSizeBytes,
      durationSec: res.validation.durationSec,
      sampleRate: res.validation.sampleRate,
      channels: res.validation.channels,
      processingMs: res.telemetry.processingMs,
      inputThroughputMBps: res.telemetry.inputThroughputMBps,
      completedAtIso: res.completedAtIso,
    };
    setSessionHistory((prev) => [entry, ...prev].slice(0, MAX_HISTORY_ITEMS));
  }, []);

  const inspectFile = useCallback(
    async (file: File) => {
      const token = ++activeSessionTokenRef.current;
      revokeActiveResultUrl();
      setSelectedFile(file);
      setAnalysis(null);
      setResult(null);
      setError(null);
      setProgress(0);
      setElapsedMs(0);
      setIsAnalyzing(true);
      setStage(ffmpegService.isLoaded() ? 'analyzing' : 'loading-engine');

      try {
        await ensureEngine();
        if (activeSessionTokenRef.current !== token) return;
        setStage('analyzing');

        const analyzed = await analyzeMediaFile(file);
        if (activeSessionTokenRef.current !== token) return;

        syncFromService();
        setAnalysis(analyzed);

        const defaultStream =
          analyzed.audioStreams.find((s) => s.isDefault) ?? analyzed.audioStreams[0];
        setSettings((prev) => ({
          ...prev,
          audioStreamIndex: defaultStream ? defaultStream.audioIndex : 0,
        }));
        setStage('idle');
      } catch (err) {
        if (activeSessionTokenRef.current !== token) return;
        const known =
          err && typeof err === 'object' && 'sonoraError' in err
            ? (err as { sonoraError: SonoraError; analysis?: MediaAnalysisResult })
            : null;
        if (known?.analysis) {
          setAnalysis(known.analysis);
        }
        setError(known?.sonoraError ?? toSonoraError(err, 'Media Inspection Failed'));
        setStage('error');
      } finally {
        if (activeSessionTokenRef.current === token) {
          setIsAnalyzing(false);
        }
      }
    },
    [ensureEngine, revokeActiveResultUrl, setSelectedFile, syncFromService],
  );

  const handleFilesAdded = useCallback(
    async (fileList: FileList | File[]) => {
      const files = Array.from(fileList).filter(Boolean);
      if (files.length === 0) return;

      if (files.length === 1 && batchQueue.length === 0) {
        await inspectFile(files[0]);
        return;
      }

      if (!selectedFile && batchQueue.length === 0 && files.length > 1) {
        enqueueFiles(files, settings);
        // Inspect first file in preview panel for convenience while keeping full batch queue ready
        await inspectFile(files[0]);
        return;
      }

      enqueueFiles(files, settings);
    },
    [batchQueue.length, enqueueFiles, inspectFile, selectedFile, settings],
  );

  const removeSelectedFile = useCallback(() => {
    activeSessionTokenRef.current += 1;
    if (isExtractingRef.current) {
      ffmpegService.cancelActiveJob('File removed by user.');
      isExtractingRef.current = false;
    }
    revokeActiveResultUrl();
    setSelectedFile(null);
    setAnalysis(null);
    setResult(null);
    setError(null);
    setSettings(createDefaultSettings());
    setProgress(0);
    setElapsedMs(0);
    setIsAnalyzing(false);
    setStage('idle');
  }, [revokeActiveResultUrl, setSelectedFile]);

  const setAudioTrack = useCallback((audioIndex: number) => {
    setSettings((prev) => ({ ...prev, audioStreamIndex: audioIndex }));
  }, []);

  const setOutputFormat = useCallback((format: OutputFormatId) => {
    setSettings((prev) => ({
      ...prev,
      format,
      quality: getDefaultQualityForFormat(format),
    }));
  }, []);

  const setQuality = useCallback((quality: QualityOptionId) => {
    setSettings((prev) => ({ ...prev, quality }));
  }, []);

  const startExtraction = useCallback(async () => {
    if (!selectedFile || !analysis || !analysis.hasAudio) return;
    if (isExtractingRef.current || isAnalyzing) return;

    const token = ++activeSessionTokenRef.current;
    isExtractingRef.current = true;
    revokeActiveResultUrl();
    setResult(null);
    setError(null);
    setProgress(0);
    setElapsedMs(0);

    const startTime = performance.now();
    const timer = window.setInterval(() => {
      setElapsedMs(performance.now() - startTime);
    }, 120);

    try {
      if (!ffmpegService.isLoaded()) {
        setStage('loading-engine');
        await ensureEngine();
      }
      if (activeSessionTokenRef.current !== token) return;

      setStage(settings.format === 'original' ? 'extracting' : 'encoding');
      const extracted = await runAudioExtraction(selectedFile, analysis, settings);

      if (activeSessionTokenRef.current !== token) {
        URL.revokeObjectURL(extracted.objectUrl);
        return;
      }

      setStage('preparing-download');
      currentResultUrlRef.current = extracted.objectUrl;
      setProgress(1);
      setResult(extracted);
      setStage('completed');
      recordHistory(extracted);
    } catch (err) {
      if (activeSessionTokenRef.current !== token) return;
      const sonoraErr = toSonoraError(err, 'Audio Extraction Failed');
      setError(sonoraErr);
      setStage(sonoraErr.code === 'CANCELLED' ? 'cancelled' : 'error');
    } finally {
      window.clearInterval(timer);
      isExtractingRef.current = false;
    }
  }, [
    analysis,
    ensureEngine,
    isAnalyzing,
    recordHistory,
    revokeActiveResultUrl,
    selectedFile,
    settings,
  ]);

  const cancelExtraction = useCallback(() => {
    if (!isExtractingRef.current && !isAnalyzing) return;
    activeSessionTokenRef.current += 1;
    isExtractingRef.current = false;
    setIsAnalyzing(false);
    ffmpegService.cancelActiveJob('Extraction was cancelled by the user.');
    setStage('cancelled');
    setError({
      code: 'CANCELLED',
      title: 'Extraction Cancelled',
      message: 'Processing was stopped and temporary WebAssembly resources were cleaned up.',
      recoverable: true,
    });
  }, [isAnalyzing]);

  const retryAction = useCallback(async () => {
    if (!selectedFile) return;
    if (!analysis) {
      await inspectFile(selectedFile);
      return;
    }
    await startExtraction();
  }, [analysis, inspectFile, selectedFile, startExtraction]);

  const resetForAnother = useCallback(() => {
    removeSelectedFile();
  }, [removeSelectedFile]);

  const downloadOutput = useCallback(
    (targetResult?: ExtractionResult) => {
      const item = targetResult ?? result;
      if (!item) return;
      try {
        const { downloadInitMs } = triggerBrowserDownload(
          item.blob,
          item.outputFileName,
          item.objectUrl,
        );
        if (!targetResult || targetResult.id === result?.id) {
          setResult((prev) =>
            prev
              ? {
                  ...prev,
                  telemetry: {
                    ...prev.telemetry,
                    browserDownloadInitMs: downloadInitMs,
                  },
                }
              : prev,
          );
        }
      } catch (err) {
        setError(toSonoraError(err, 'Download Failed'));
      }
    },
    [result],
  );

  const directSaveOutput = useCallback(
    async (targetResult?: ExtractionResult) => {
      const item = targetResult ?? result;
      if (!item) return;
      try {
        const res = await saveAudioDirectlyToDisk(item);
        if (res.cancelled) return;
        if (!targetResult || targetResult.id === result?.id) {
          setResult((prev) =>
            prev
              ? {
                  ...prev,
                  telemetry: {
                    ...prev.telemetry,
                    directSaveWriteMs: res.writeMs,
                    directSaveThroughputMBps: res.throughputMBps,
                  },
                }
              : prev,
          );
        }
      } catch (err) {
        setError(toSonoraError(err, 'Direct Disk Write Failed'));
      }
    },
    [result],
  );

  const runBatchQueue = useCallback(async () => {
    if (isBatchRunning || isExtractingRef.current || batchQueue.length === 0) return;

    setIsBatchRunning(true);
    setBatchCancelled(false);
    batchCancelRef.current = false;

    try {
      await ensureEngine();

      for (const item of batchQueue) {
        if (batchCancelRef.current) break;
        if (item.status === 'completed') continue;

        updateBatchItem(item.id, (curr) => ({
          ...curr,
          status: 'analyzing',
          stage: 'analyzing',
          progress: 0,
          error: undefined,
        }));

        try {
          const itemAnalysis = item.analysis ?? (await analyzeMediaFile(item.file));
          if (batchCancelRef.current) break;

          const defaultStream =
            itemAnalysis.audioStreams.find((s) => s.isDefault) ?? itemAnalysis.audioStreams[0];

          const effectiveSettings: ExtractionSettings = {
            ...settings,
            audioStreamIndex: defaultStream ? defaultStream.audioIndex : 0,
          };

          updateBatchItem(item.id, (curr) => ({
            ...curr,
            analysis: itemAnalysis,
            settings: effectiveSettings,
            status: 'processing',
            stage: effectiveSettings.format === 'original' ? 'extracting' : 'encoding',
          }));

          activeBatchItemIdRef.current = item.id;
          const extracted = await runAudioExtraction(
            item.file,
            itemAnalysis,
            effectiveSettings,
          );
          activeBatchItemIdRef.current = null;

          if (batchCancelRef.current) {
            URL.revokeObjectURL(extracted.objectUrl);
            break;
          }

          updateBatchItem(item.id, (curr) => ({
            ...curr,
            status: 'completed',
            stage: 'completed',
            progress: 1,
            result: extracted,
          }));
          recordHistory(extracted);
        } catch (err) {
          const sonoraErr = toSonoraError(err, 'Batch Item Failed');
          updateBatchItem(item.id, (curr) => ({
            ...curr,
            status: sonoraErr.code === 'CANCELLED' ? 'cancelled' : 'error',
            stage: sonoraErr.code === 'CANCELLED' ? 'cancelled' : 'error',
            error: sonoraErr,
          }));
          if (batchCancelRef.current) break;
        }
      }
    } finally {
      activeBatchItemIdRef.current = null;
      setIsBatchRunning(false);
    }
  }, [batchQueue, ensureEngine, isBatchRunning, recordHistory, settings, updateBatchItem]);

  const cancelBatchQueue = useCallback(() => {
    batchCancelRef.current = true;
    setBatchCancelled(true);
    ffmpegService.cancelActiveJob('Batch processing cancelled by user.');
    setIsBatchRunning(false);
  }, []);

  const downloadAllBatchZip = useCallback(async () => {
    const completed = batchQueue
      .map((b) => b.result)
      .filter((r): r is ExtractionResult => Boolean(r));
    if (completed.length === 0) return;
    await downloadBatchAsZip(completed);
  }, [batchQueue]);

  return {
    loadState,
    capabilities,
    engineError,
    ensureEngine,
    selectedFile,
    isDragging,
    setIsDragging,
    analysis,
    isAnalyzing,
    settings,
    setAudioTrack,
    setOutputFormat,
    setQuality,
    stage,
    progress,
    elapsedMs,
    result,
    error,
    sessionHistory,
    clearHistory: () => setSessionHistory([]),
    handleFilesAdded,
    inspectFile,
    removeSelectedFile,
    startExtraction,
    cancelExtraction,
    retryAction,
    resetForAnother,
    downloadOutput,
    directSaveOutput,
    batchQueue,
    isBatchRunning,
    batchCancelled,
    runBatchQueue,
    cancelBatchQueue,
    removeBatchItem,
    clearBatchQueue,
    downloadAllBatchZip,
  };
}
