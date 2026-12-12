import type { ExtractionStage } from '../types/conversion';

interface ProgressIndicatorProps {
  stage: ExtractionStage;
  progress: number;
  hasDuration: boolean;
}

const STAGE_LABELS: Record<ExtractionStage, string> = {
  idle: 'Ready',
  'loading-engine': 'Loading WebAssembly engine',
  analyzing: 'Analyzing media & detecting tracks',
  extracting: 'Extracting original audio stream',
  encoding: 'Encoding audio output',
  validating: 'Validating audio integrity',
  'preparing-download': 'Preparing download',
  completed: 'Completed',
  cancelled: 'Cancelled',
  error: 'Failed',
};

function getStageLabel(stage: ExtractionStage): string {
  return STAGE_LABELS[stage] ?? 'Processing';
}

export function ProgressIndicator({ stage, progress, hasDuration }: ProgressIndicatorProps) {
  const clamped = Math.max(0, Math.min(1, progress));
  const isDeterminate = hasDuration && clamped > 0;
  const percent = Math.round(clamped * 100);

  return (
    <div className="w-full">
      <div className="mb-2 flex items-center justify-between text-xs">
        <span className="font-medium text-indigo-200" data-testid="processing-stage-label">
          {getStageLabel(stage)}
        </span>
        <span className="font-mono text-slate-300" data-testid="processing-progress-text">
          {isDeterminate ? `${percent}%` : 'Processing…'}
        </span>
      </div>

      <div
        role="progressbar"
        aria-label="Audio extraction progress"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={isDeterminate ? percent : undefined}
        className="h-2.5 w-full overflow-hidden rounded-full border border-white/[0.06] bg-white/[0.04]"
      >
        {isDeterminate ? (
          <div
            className="h-full rounded-full bg-gradient-to-r from-indigo-500 via-violet-500 to-sky-400 transition-[width] duration-150 ease-out"
            style={{ width: `${Math.max(3, percent)}%` }}
          />
        ) : (
          <div className="h-full w-2/5 animate-pulse rounded-full bg-gradient-to-r from-indigo-500/80 via-violet-400/90 to-sky-400/80" />
        )}
      </div>
    </div>
  );
}
