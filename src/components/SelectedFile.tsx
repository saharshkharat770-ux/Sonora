import { useRef } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cpu,
  FileVideo,
  Loader2,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { EngineCapabilities, EngineLoadState, MediaAnalysisResult } from '../types/media';
import { formatDuration } from '../utils/formatDuration';
import {
  formatChannels,
  formatFileSize,
  formatSampleRate,
} from '../utils/formatFileSize';

interface SelectedFileProps {
  file: File;
  analysis: MediaAnalysisResult | null;
  isAnalyzing: boolean;
  loadState: EngineLoadState;
  capabilities: EngineCapabilities | null;
  selectedAudioIndex: number;
  disabled?: boolean;
  onReplaceFile: (files: FileList) => void;
  onRemoveFile: () => void;
}

export function SelectedFile({
  file,
  analysis,
  isAnalyzing,
  loadState,
  capabilities,
  selectedAudioIndex,
  disabled = false,
  onReplaceFile,
  onRemoveFile,
}: SelectedFileProps) {
  const replaceInputRef = useRef<HTMLInputElement>(null);

  const activeAudio =
    analysis?.audioStreams.find((s) => s.audioIndex === selectedAudioIndex) ??
    analysis?.audioStreams[0];
  const primaryVideo = analysis?.videoStreams[0];

  return (
    <div className="sonora-surface rounded-2xl p-5 sm:p-6" data-testid="selected-file-panel">
      <input
        ref={replaceInputRef}
        type="file"
        aria-label="Replace selected video file"
        data-testid="replace-file-input"
        className="sr-only"
        onChange={(e) => {
          if (e.target.files && e.target.files.length > 0) {
            onReplaceFile(e.target.files);
          }
          e.target.value = '';
        }}
      />

      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 items-start gap-3.5">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-indigo-400/25 bg-indigo-500/15 text-indigo-300">
            <FileVideo className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3
                className="truncate font-display text-base font-semibold text-white sm:text-lg"
                title={file.name}
                data-testid="selected-file-name"
              >
                {file.name}
              </h3>
              {isAnalyzing ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-indigo-400/25 bg-indigo-500/10 px-2.5 py-0.5 text-xs font-medium text-indigo-200">
                  <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
                  {loadState === 'loading' ? 'Loading FFmpeg Engine...' : 'Analyzing Media...'}
                </span>
              ) : analysis?.isCompatible ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 py-0.5 text-xs font-medium text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  Compatible
                </span>
              ) : analysis ? (
                <span className="inline-flex items-center gap-1 rounded-full border border-rose-500/25 bg-rose-500/10 px-2.5 py-0.5 text-xs font-medium text-rose-300">
                  <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                  Incompatible
                </span>
              ) : null}
            </div>

            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-400">
              <span className="font-mono">{formatFileSize(file.size)}</span>
              {analysis && (
                <>
                  <span>•</span>
                  <span>{analysis.containerFormatLongName}</span>
                  <span>•</span>
                  <span className="font-mono">{formatDuration(analysis.durationSec)}</span>
                </>
              )}
              {capabilities && (
                <>
                  <span>•</span>
                  <span className="inline-flex items-center gap-1 text-slate-400">
                    <Cpu className="h-3 w-3 text-indigo-400" aria-hidden="true" />
                    FFmpeg {capabilities.ffmpegVersion} (
                    {capabilities.threadMode === 'multi-thread' ? 'MT WASM' : 'ST WASM'}
                    {capabilities.simdEnabled ? ' · SIMD' : ''})
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={() => replaceInputRef.current?.click()}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-white/20 hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Change File</span>
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={onRemoveFile}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-rose-300 transition-colors hover:border-rose-400/30 hover:bg-rose-500/10 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Remove File</span>
          </button>
        </div>
      </div>

      {analysis && (
        <div className="mt-5 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
          <InfoCell label="Video Stream" value={primaryVideo ? `${primaryVideo.codecName.toUpperCase()}${primaryVideo.width && primaryVideo.height ? ` (${primaryVideo.width}×${primaryVideo.height})` : ''}` : 'Audio-only'} />
          <InfoCell label="Audio Tracks" value={String(analysis.audioStreams.length)} mono />
          <InfoCell label="Audio Codec" value={activeAudio ? activeAudio.codecName.toUpperCase() : 'None'} mono />
          <InfoCell label="Sample Rate" value={activeAudio ? formatSampleRate(activeAudio.sampleRate) : '—'} mono />
          <InfoCell label="Channels" value={activeAudio ? formatChannels(activeAudio.channels, activeAudio.channelLayout) : '—'} />
          <InfoCell label="Duration" value={formatDuration(analysis.durationSec)} mono />
        </div>
      )}

      {analysis && analysis.warnings.length > 0 && (
        <div className="mt-4 space-y-2">
          {analysis.warnings.map((warning) => (
            <div
              key={warning}
              className="flex items-start gap-2 rounded-xl border border-amber-500/20 bg-amber-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-amber-200"
            >
              <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" aria-hidden="true" />
              <span>{warning}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function InfoCell({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="sonora-card rounded-xl px-3 py-2.5">
      <div className="text-[11px] font-medium text-slate-400">{label}</div>
      <div className={`mt-0.5 truncate text-xs font-semibold text-slate-100 ${mono ? 'font-mono' : ''}`} title={value}>
        {value}
      </div>
    </div>
  );
}
