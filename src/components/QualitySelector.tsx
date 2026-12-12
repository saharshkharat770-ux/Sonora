import { Info } from 'lucide-react';
import type { AudioStreamInfo } from '../types/media';
import type { OutputFormatId, QualityOptionId } from '../types/conversion';
import {
  estimateOutputSizeBytes,
  getFormatSpec,
  getOriginalAudioCopyPlan,
  getProcessingModeLabel,
  getQualityTransparencyNotices,
} from '../utils/formatCapabilities';
import { formatFileSize } from '../utils/formatFileSize';

interface QualitySelectorProps {
  formatId: OutputFormatId;
  qualityId: QualityOptionId;
  selectedStream: AudioStreamInfo | undefined;
  durationSec: number | null;
  containerFormatName: string;
  onSelectQuality: (qualityId: QualityOptionId) => void;
  disabled?: boolean;
}

export function QualitySelector({
  formatId,
  qualityId,
  selectedStream,
  durationSec,
  containerFormatName,
  onSelectQuality,
  disabled = false,
}: QualitySelectorProps) {
  const spec = getFormatSpec(formatId);
  const copyPlan = getOriginalAudioCopyPlan(selectedStream, containerFormatName);
  const notices = getQualityTransparencyNotices(selectedStream, formatId, qualityId);
  const estimatedBytes = estimateOutputSizeBytes(selectedStream, durationSec, formatId, qualityId);

  return (
    <div className="sonora-surface rounded-2xl p-5 sm:p-6" data-testid="quality-selector">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-sm font-semibold text-white">
            Quality &amp; Encoding Profile
          </h3>
          <p className="text-xs text-slate-400">{getProcessingModeLabel(spec.mode)}</p>
        </div>

        {estimatedBytes !== null && (
          <div className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-right">
            <span className="block text-[10px] font-medium uppercase tracking-wider text-slate-400">
              Estimated Size
            </span>
            <span className="font-mono text-xs font-semibold text-slate-200" data-testid="estimated-output-size">
              ~{formatFileSize(estimatedBytes)} (estimate)
            </span>
          </div>
        )}
      </div>

      {formatId === 'original' ? (
        <div className="mt-3.5 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-3.5 text-xs leading-relaxed text-emerald-200">
          <div className="font-semibold text-emerald-100">
            Original Audio Preserved — No Re-encoding (.{copyPlan.targetExtension})
          </div>
          <p className="mt-1 text-emerald-200/90">{copyPlan.explanation}</p>
        </div>
      ) : (
        <div className="mt-3.5 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {spec.qualityPresets.map((preset) => {
            const isSelected = preset.id === qualityId;
            return (
              <button
                key={preset.id}
                type="button"
                disabled={disabled}
                data-testid={`quality-option-${preset.id}`}
                aria-pressed={isSelected}
                onClick={() => onSelectQuality(preset.id)}
                className={`cursor-pointer rounded-xl border p-3 text-left transition-all ${
                  isSelected
                    ? 'border-indigo-400/60 bg-indigo-500/15 ring-1 ring-indigo-400/35'
                    : 'border-white/[0.08] bg-white/[0.025] hover:border-white/20 hover:bg-white/[0.05]'
                } disabled:cursor-not-allowed disabled:opacity-50`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-white">{preset.shortLabel}</span>
                  {preset.isDefault && (
                    <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-slate-300">
                      Recommended
                    </span>
                  )}
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                  {preset.description}
                </p>
              </button>
            );
          })}
        </div>
      )}

      {notices.length > 0 && (
        <div className="mt-3.5 space-y-2">
          {notices.map((note) => (
            <div
              key={note}
              className="flex items-start gap-2 rounded-xl border border-indigo-400/20 bg-indigo-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-slate-300"
            >
              <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-indigo-300" aria-hidden="true" />
              <span>{note}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
