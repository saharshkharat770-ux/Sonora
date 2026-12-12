import { XCircle } from 'lucide-react';
import type { ExtractionStage } from '../types/conversion';
import { formatElapsedMs } from '../utils/formatDuration';
import { ProgressIndicator } from './ProgressIndicator';

interface ProcessingPanelProps {
  fileName: string;
  stage: ExtractionStage;
  progress: number;
  elapsedMs: number;
  hasDuration: boolean;
  onCancel: () => void;
}

const WAVE_HEIGHTS = [42, 76, 54, 96, 68, 88, 48, 92, 60, 82, 44, 72];

export function ProcessingPanel({
  fileName,
  stage,
  progress,
  elapsedMs,
  hasDuration,
  onCancel,
}: ProcessingPanelProps) {
  return (
    <div
      className="sonora-surface rounded-2xl p-6 sm:p-8"
      data-testid="processing-panel"
      aria-live="polite"
    >
      <div className="flex flex-col items-center text-center">
        <div className="mb-5 flex h-14 items-center justify-center gap-1.5" aria-hidden="true">
          {WAVE_HEIGHTS.map((height, idx) => (
            <span
              key={idx}
              className="sonora-wave-bar w-1.5 rounded-full bg-gradient-to-t from-indigo-500 via-violet-400 to-sky-300"
              style={{
                height: `${Math.round((height / 100) * 44)}px`,
                animationDelay: `${idx * 90}ms`,
              }}
            />
          ))}
        </div>

        <h3 className="font-display text-lg font-semibold text-white">
          Processing Audio Locally
        </h3>
        <p className="mt-1 max-w-md truncate text-xs text-slate-400" title={fileName}>
          {fileName}
        </p>

        <div className="mt-6 w-full max-w-lg">
          <ProgressIndicator stage={stage} progress={progress} hasDuration={hasDuration} />
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-4 text-xs text-slate-400">
          <span>
            Elapsed: <strong className="font-mono text-slate-200">{formatElapsedMs(elapsedMs)}</strong>
          </span>
          <span>•</span>
          <span>Browser UI remains responsive in Web Worker</span>
        </div>

        <button
          type="button"
          onClick={onCancel}
          data-testid="cancel-extraction-btn"
          className="mt-6 inline-flex cursor-pointer items-center gap-2 rounded-xl border border-rose-400/25 bg-rose-500/10 px-4 py-2 text-xs font-semibold text-rose-200 transition-colors hover:border-rose-400/45 hover:bg-rose-500/20"
        >
          <XCircle className="h-4 w-4" aria-hidden="true" />
          <span>Cancel Extraction</span>
        </button>
      </div>
    </div>
  );
}
