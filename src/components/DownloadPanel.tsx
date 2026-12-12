import {
  CheckCircle2,
  Download,
  Gauge,
  HardDriveDownload,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import type { ExtractionResult } from '../types/conversion';
import { supportsFileSystemSavePicker } from '../services/downloadService';
import { formatDuration, formatElapsedMs } from '../utils/formatDuration';
import {
  formatBitrate,
  formatChannels,
  formatFileSize,
  formatSampleRate,
  formatSpeedLabel,
} from '../utils/formatFileSize';
import { AudioPlayer } from './AudioPlayer';

interface DownloadPanelProps {
  result: ExtractionResult;
  onDownload: () => void;
  onDirectSave: () => void;
  onReset: () => void;
}

export function DownloadPanel({
  result,
  onDownload,
  onDirectSave,
  onReset,
}: DownloadPanelProps) {
  const { validation, telemetry } = result;
  const canDirectSave = supportsFileSystemSavePicker();

  return (
    <div className="sonora-surface rounded-2xl p-6 sm:p-8" data-testid="completion-panel">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Output Validated &amp; Verified Decodable</span>
          </div>
          <h2 className="mt-3 font-display text-2xl font-bold tracking-tight text-white">
            Your audio is ready.
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            {result.processingMethodLabel} · Source codec{' '}
            <span className="font-mono text-slate-300">{result.sourceAudioCodec.toUpperCase()}</span>
          </p>
        </div>

        <button
          type="button"
          onClick={onReset}
          data-testid="convert-another-btn"
          className="inline-flex shrink-0 cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-2.5 text-xs font-medium text-slate-200 transition-colors hover:border-white/20 hover:bg-white/[0.08] hover:text-white"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Convert Another Video</span>
        </button>
      </div>

      <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
        <StatBox label="Output File" value={result.outputFileName} />
        <StatBox label="Format" value={`${result.outputExtension.toUpperCase()} (${validation.outputCodec.toUpperCase()})`} mono />
        <StatBox label="File Size" value={formatFileSize(validation.outputSizeBytes)} mono testId="output-file-size" />
        <StatBox label="Duration" value={formatDuration(validation.durationSec)} mono testId="output-duration" />
        <StatBox label="Sample Rate" value={formatSampleRate(validation.sampleRate)} mono />
        <StatBox label="Channels" value={formatChannels(validation.channels, validation.channelLayout)} />
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        <StatBox label="Output Bitrate" value={formatBitrate(validation.bitrateBps)} mono />
        <StatBox label="Extraction Method" value={result.qualityLabel} />
        <StatBox
          label={result.processingMode === 'stream-copy' ? 'Input Throughput' : 'Processing Time'}
          value={
            result.processingMode === 'stream-copy'
              ? `${formatSpeedLabel(telemetry.inputThroughputMBps)} (${formatElapsedMs(telemetry.processingMs)})`
              : `${formatElapsedMs(telemetry.processingMs)}${telemetry.realtimeFactor ? ` (${telemetry.realtimeFactor.toFixed(1)}x RT)` : ''}`
          }
          mono
          testId="measured-processing-metric"
        />
        <StatBox
          label={telemetry.directSaveThroughputMBps ? 'Disk Write Speed' : 'Output Prep'}
          value={
            telemetry.directSaveThroughputMBps
              ? `${formatSpeedLabel(telemetry.directSaveThroughputMBps)} (${formatElapsedMs(telemetry.directSaveWriteMs)})`
              : `${formatElapsedMs(telemetry.blobPrepMs)} (${telemetry.threadMode === 'multi-thread' ? 'MT' : 'ST'} WASM)`
          }
          mono
        />
      </div>

      <div className="mt-6">
        <AudioPlayer
          key={result.id}
          src={result.objectUrl}
          mimeType={result.outputMimeType}
          extension={result.outputExtension}
          sourceBlob={result.blob}
          expectedDurationSec={validation.durationSec}
          title={result.outputFileName}
        />
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={onDownload}
          data-testid="download-audio-btn"
          className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 px-6 py-3.5 text-sm font-semibold text-white shadow-[0_12px_32px_-10px_rgba(99,102,241,0.8)] transition-all hover:brightness-110 active:scale-[0.98]"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>Download Audio</span>
        </button>

        {canDirectSave && (
          <button
            type="button"
            onClick={onDirectSave}
            data-testid="direct-save-btn"
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/12 bg-white/[0.04] px-4 py-3.5 text-sm font-medium text-slate-200 transition-colors hover:border-white/25 hover:bg-white/[0.08] hover:text-white"
          >
            <HardDriveDownload className="h-4 w-4 text-sky-400" aria-hidden="true" />
            <span>Save As (Direct Write)</span>
          </button>
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-3 text-[11px] text-slate-400">
        <div className="flex flex-wrap items-center gap-2">
          <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
          <span>{validation.validationNotes.join(' · ')}</span>
        </div>
        <div className="flex items-center gap-1.5 font-mono text-slate-400">
          <Gauge className="h-3.5 w-3.5 text-indigo-400" aria-hidden="true" />
          <span>
            Analysis {formatElapsedMs(telemetry.analysisMs)} · Validation{' '}
            {formatElapsedMs(telemetry.validationMs)}
          </span>
        </div>
      </div>
    </div>
  );
}

function StatBox({
  label,
  value,
  mono = false,
  testId,
}: {
  label: string;
  value: string;
  mono?: boolean;
  testId?: string;
}) {
  return (
    <div className="sonora-card rounded-xl px-3 py-2.5">
      <div className="text-[11px] font-medium text-slate-400">{label}</div>
      <div
        className={`mt-0.5 truncate text-xs font-semibold text-slate-100 ${mono ? 'font-mono' : ''}`}
        title={value}
        data-testid={testId}
      >
        {value}
      </div>
    </div>
  );
}
