import { Clock, Trash2 } from 'lucide-react';
import type { SessionHistoryItem } from '../types/conversion';
import { formatDuration, formatElapsedMs } from '../utils/formatDuration';
import {
  formatFileSize,
  formatSampleRate,
  formatSpeedLabel,
} from '../utils/formatFileSize';

interface SessionHistoryPanelProps {
  items: SessionHistoryItem[];
  onClear: () => void;
}

export function SessionHistoryPanel({ items, onClear }: SessionHistoryPanelProps) {
  if (items.length === 0) return null;

  return (
    <section
      className="sonora-surface mt-6 rounded-2xl p-5 sm:p-6"
      aria-label="Current session extraction history"
      data-testid="session-history-panel"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Clock className="h-4 w-4 text-indigo-400" aria-hidden="true" />
          <h3 className="font-display text-sm font-semibold text-white">
            Session History ({items.length})
          </h3>
        </div>

        <button
          type="button"
          onClick={onClear}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1 text-xs font-medium text-slate-300 hover:bg-white/[0.08]"
        >
          <Trash2 className="h-3 w-3" aria-hidden="true" />
          <span>Clear</span>
        </button>
      </div>
      <p className="mt-1 text-[11px] text-slate-400">
        Metadata-only log for this browser session; extracted audio bytes are not retained after reset.
      </p>

      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[540px] text-left text-xs">
          <thead>
            <tr className="border-b border-white/[0.07] text-[11px] text-slate-400">
              <th className="pb-2 font-medium">Output File</th>
              <th className="pb-2 font-medium">Format</th>
              <th className="pb-2 font-medium">Duration</th>
              <th className="pb-2 font-medium">Sample Rate</th>
              <th className="pb-2 font-medium">Output Size</th>
              <th className="pb-2 font-medium">Time / Rate</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-white/[0.05]">
            {items.map((item) => (
              <tr key={item.id} className="text-slate-300">
                <td className="py-2 pr-3 font-medium text-white max-w-[200px] truncate" title={item.outputFileName}>
                  {item.outputFileName}
                </td>
                <td className="py-2 pr-3 font-mono uppercase">{item.outputFormat}</td>
                <td className="py-2 pr-3 font-mono">{formatDuration(item.durationSec)}</td>
                <td className="py-2 pr-3 font-mono">{formatSampleRate(item.sampleRate)}</td>
                <td className="py-2 pr-3 font-mono">{formatFileSize(item.outputSizeBytes)}</td>
                <td className="py-2 font-mono text-slate-400">
                  {formatElapsedMs(item.processingMs)}
                  {item.processingMode === 'stream-copy'
                    ? ` · ${formatSpeedLabel(item.inputThroughputMBps)}`
                    : ''}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
