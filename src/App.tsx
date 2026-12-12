import { MotionConfig, motion } from 'framer-motion';
import { AlertTriangle, Play, RefreshCw, Sparkles } from 'lucide-react';
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { UploadZone } from './components/UploadZone';
import { SelectedFile } from './components/SelectedFile';
import { AudioTrackSelector } from './components/AudioTrackSelector';
import { FormatSelector } from './components/FormatSelector';
import { QualitySelector } from './components/QualitySelector';
import { ProcessingPanel } from './components/ProcessingPanel';
import { DownloadPanel } from './components/DownloadPanel';
import { BatchQueuePanel } from './components/BatchQueuePanel';
import { SessionHistoryPanel } from './components/SessionHistoryPanel';
import { InfoSections } from './components/InfoSections';
import { Footer } from './components/Footer';
import { useAudioExtraction } from './hooks/useAudioExtraction';

export function App() {
  const {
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
    clearHistory,
    handleFilesAdded,
    removeSelectedFile,
    startExtraction,
    cancelExtraction,
    retryAction,
    resetForAnother,
    downloadOutput,
    directSaveOutput,
    batchQueue,
    isBatchRunning,
    runBatchQueue,
    cancelBatchQueue,
    removeBatchItem,
    clearBatchQueue,
    downloadAllBatchZip,
  } = useAudioExtraction();

  const isProcessing =
    stage === 'loading-engine' ||
    stage === 'analyzing' ||
    stage === 'extracting' ||
    stage === 'encoding' ||
    stage === 'validating' ||
    stage === 'preparing-download';

  const selectedAudioStream =
    analysis?.audioStreams.find((s) => s.audioIndex === settings.audioStreamIndex) ??
    analysis?.audioStreams[0];

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen bg-[#07080d] text-[#f4f5f8]">
        <Navbar onResetHome={resetForAnother} />

        <main>
          <Hero>
            {!selectedFile && (
              <UploadZone
                isDragging={isDragging}
                onDraggingChange={setIsDragging}
                onFilesSelected={handleFilesAdded}
              />
            )}

            {selectedFile && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22 }}
                className="space-y-4"
              >
                <SelectedFile
                  file={selectedFile}
                  analysis={analysis}
                  isAnalyzing={isAnalyzing}
                  loadState={loadState}
                  capabilities={capabilities}
                  selectedAudioIndex={settings.audioStreamIndex}
                  disabled={isProcessing || isBatchRunning}
                  onReplaceFile={handleFilesAdded}
                  onRemoveFile={removeSelectedFile}
                />

                {engineError && loadState === 'error' && (
                  <div
                    role="alert"
                    data-testid="engine-error-banner"
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-rose-500/30 bg-rose-500/10 px-5 py-4 text-xs text-rose-200"
                  >
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />
                      <div>
                        <div className="font-semibold text-rose-100">Media Engine Load Failed</div>
                        <p className="mt-0.5 text-rose-200/90">{engineError}</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => void ensureEngine().catch(() => undefined)}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-300/30 bg-rose-400/15 px-3 py-1.5 font-semibold text-rose-100 hover:bg-rose-400/25"
                    >
                      <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Retry Engine</span>
                    </button>
                  </div>
                )}

                {error && (
                  <div
                    role="alert"
                    data-testid="extraction-error-banner"
                    className="rounded-2xl border border-rose-500/30 bg-rose-500/10 p-5 text-xs text-rose-200"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />
                        <div>
                          <div className="font-display text-sm font-semibold text-rose-100">
                            {error.title}
                          </div>
                          <p className="mt-1 leading-relaxed text-rose-200/90">{error.message}</p>
                          {error.details && (
                            <pre className="mt-2 max-h-24 overflow-auto rounded-lg bg-black/30 p-2 font-mono text-[10px] text-rose-200/80">
                              {error.details}
                            </pre>
                          )}
                        </div>
                      </div>
                      {error.recoverable && (
                        <button
                          type="button"
                          onClick={() => void retryAction()}
                          data-testid="retry-action-btn"
                          className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg border border-rose-300/30 bg-rose-400/15 px-3 py-1.5 font-semibold text-rose-100 hover:bg-rose-400/25"
                        >
                          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Retry</span>
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {isProcessing && stage !== 'analyzing' && stage !== 'loading-engine' && (
                  <ProcessingPanel
                    fileName={selectedFile.name}
                    stage={stage}
                    progress={progress}
                    elapsedMs={elapsedMs}
                    hasDuration={Boolean(analysis?.durationSec)}
                    onCancel={cancelExtraction}
                  />
                )}

                {!isProcessing && result && stage === 'completed' && (
                  <DownloadPanel
                    result={result}
                    onDownload={() => downloadOutput()}
                    onDirectSave={() => void directSaveOutput()}
                    onReset={resetForAnother}
                  />
                )}

                {analysis && analysis.hasAudio && !isProcessing && !result && (
                  <>
                    <AudioTrackSelector
                      streams={analysis.audioStreams}
                      selectedIndex={settings.audioStreamIndex}
                      onSelect={setAudioTrack}
                      disabled={isBatchRunning}
                    />

                    <FormatSelector
                      capabilities={capabilities}
                      selectedFormat={settings.format}
                      selectedStream={selectedAudioStream}
                      containerFormatName={analysis.containerFormatName}
                      onSelectFormat={setOutputFormat}
                      disabled={isBatchRunning}
                    />

                    <QualitySelector
                      formatId={settings.format}
                      qualityId={settings.quality}
                      selectedStream={selectedAudioStream}
                      durationSec={analysis.durationSec}
                      containerFormatName={analysis.containerFormatName}
                      onSelectQuality={setQuality}
                      disabled={isBatchRunning}
                    />

                    <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                      <div className="flex items-center gap-2 text-xs text-slate-400">
                        <Sparkles className="h-4 w-4 text-indigo-400" aria-hidden="true" />
                        <span>
                          Output is validated via FFprobe &amp; stream decoding before download.
                        </span>
                      </div>

                      <button
                        type="button"
                        disabled={!analysis.isCompatible || isAnalyzing || isProcessing || isBatchRunning}
                        onClick={() => void startExtraction()}
                        data-testid="extract-audio-btn"
                        className="inline-flex cursor-pointer items-center gap-2.5 rounded-xl bg-gradient-to-r from-indigo-500 via-violet-500 to-indigo-500 px-7 py-3.5 text-sm font-semibold text-white shadow-[0_12px_36px_-10px_rgba(99,102,241,0.85)] transition-all hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
                      >
                        <Play className="h-4 w-4 fill-current" aria-hidden="true" />
                        <span>Extract Audio</span>
                      </button>
                    </div>
                  </>
                )}
              </motion.div>
            )}

            <BatchQueuePanel
              items={batchQueue}
              isRunning={isBatchRunning}
              onRunBatch={() => void runBatchQueue()}
              onCancelBatch={cancelBatchQueue}
              onDownloadItem={(res) => downloadOutput(res)}
              onDownloadAllZip={() => void downloadAllBatchZip()}
              onRemoveItem={removeBatchItem}
              onClearQueue={clearBatchQueue}
            />

            <SessionHistoryPanel items={sessionHistory} onClear={clearHistory} />
          </Hero>

          <InfoSections />
        </main>

        <Footer />
      </div>
    </MotionConfig>
  );
}

export default App;
