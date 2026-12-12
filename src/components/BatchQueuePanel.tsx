import {
  Archive,
  CheckCircle2,
  Download,
  Loader2,
  Play,
  Trash2,
  XCircle,
  AlertCircle,
} from 'lucide-react';
import type { BatchQueueItem, ExtractionResult } from '../types/conversion';
import { formatFileSize } from '../utils/formatFileSize';

interface BatchQueuePanelProps {
  items: BatchQueueItem[];
  isRunning: boolean;
  onRunBatch: () => void;
  onCancelBatch: () => void;
  onDownloadItem: (result: ExtractionResult) => void;
  onDownloadAllZip: () => void;
  onRemoveItem: (id: string) => void;
  onClearQueue: () => void;
}

export function BatchQueuePanel({
  items,
  isRunning,
  onRunBatch,
  onCancelBatch,
  onDownloadItem,
  onDownloadAllZip,
  onRemoveItem,
  onClearQueue,
}: BatchQueuePanelProps) {
  if (items.length === 0) return null;

  const completedCount = items.filter((i) => i.status === 'completed').length;
  const pendingCount = items.filter(
    (i) => i.status === 'queued' || i.status === 'ready' || i.status === 'error' || i.status === 'cancelled',
  ).length;

  return (
    <section
      className="sonora-surface mt-6 rounded-2xl p-5 sm:p-6"
      aria-label="Batch conversion queue"
      data-testid="batch-queue-panel"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="font-display text-base font-semibold text-white">
            Batch Queue ({completedCount}/{items.length} completed)
          </h3>
          <p className="text-xs text-slate-400">
            Files are processed sequentially inside the browser worker to prevent memory contention.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isRunning ? (
            <button
              type="button"
              onClick={onCancelBatch}
              data-testid="batch-cancel-btn"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-500/15 px-3.5 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-500/25"
            >
              <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Stop Batch</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={pendingCount === 0}
              onClick={onRunBatch}
              data-testid="batch-start-btn"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-indigo-500 px-4 py-2 text-xs font-semibold text-white hover:bg-indigo-400 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Process Queue</span>
            </button>
          )}

          {completedCount > 1 && !isRunning && (
            <button
              type="button"
              onClick={onDownloadAllZip}
              data-testid="batch-zip-btn"
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-500/30 bg-emerald-500/15 px-3.5 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/25"
            >
              <Archive className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download All (ZIP)</span>
            </button>
          )}

          <button
            type="button"
            disabled={isRunning}
            onClick={onClearQueue}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 text-xs font-medium text-slate-300 hover:bg-white/[0.08] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear</span>
          </button>
        </div>
      </div>

      <ul className="mt-4 space-y-2.5">
        {items.map((item) => (
          <li
            key={item.id}
            data-testid={`batch-item-${item.id}`}
            className="sonora-card flex flex-col gap-3 rounded-xl px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="truncate text-xs font-semibold text-white" title={item.file.name}>
                  {item.file.name}
                </span>
                <span className="font-mono text-[11px] text-slate-400">
                  {formatFileSize(item.file.size)}
                </span>
                <BatchStatusBadge status={item.status} progress={item.progress} />
              </div>

              {(item.status === 'processing' || item.status === 'analyzing') && (
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/[0.06]">
                  <div
                    className="h-full rounded-full bg-indigo-400 transition-[width] duration-150"
                    style={{
                      width: `${Math.max(8, Math.round(item.progress * 100))}%`,
                    }}
                  />
                </div>
              )}

              {item.error && (
                <p className="mt-1 flex items-center gap-1 text-[11px] text-rose-300">
                  <AlertCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.error.message}</span>
                </p>
              )}
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {item.result && (
                <button
                  type="button"
                  onClick={() => onDownloadItem(item.result!)}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-indigo-400/30 bg-indigo-500/15 px-3 py-1.5 text-xs font-medium text-indigo-200 hover:bg-indigo-500/25"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{item.result.outputExtension.toUpperCase()}</span>
                </button>
              )}

              {!isRunning && (
                <button
                  type="button"
                  aria-label={`Remove ${item.file.name} from queue`}
                  onClick={() => onRemoveItem(item.id)}
                  className="cursor-pointer rounded-lg p-1.5 text-slate-400 hover:bg-white/[0.06] hover:text-rose-300"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function BatchStatusBadge({
  status,
  progress,
}: {
  status: BatchQueueItem['status'];
  progress: number;
}) {
  if (status === 'completed') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-300">
        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
        Completed
      </span>
    );
  }
  if (status === 'processing' || status === 'analyzing') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-indigo-500/20 px-2 py-0.5 text-[10px] font-medium text-indigo-200">
        <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
        {status === 'analyzing' ? 'Analyzing' : `${Math.round(progress * 100)}%`}
      </span>
    );
  }
  if (status === 'error') {
    return (
      <span className="rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-medium text-rose-300">
        Error
      </span>
    );
  }
  if (status === 'cancelled') {
    return (
      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-200">
        Cancelled
      </span>
    );
  }
  return (
    <span className="rounded-full bg-white/[0.08] px-2 py-0.5 text-[10px] font-medium text-slate-300">
      Queued
    </span>
  );
}
