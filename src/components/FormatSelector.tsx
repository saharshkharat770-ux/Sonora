import { Check, Sparkles, ShieldCheck, Waves } from 'lucide-react';
import type { AudioStreamInfo, EngineCapabilities } from '../types/media';
import type { OutputFormatId } from '../types/conversion';
import {
  getAvailableOutputFormats,
  getOriginalAudioCopyPlan,
} from '../utils/formatCapabilities';

interface FormatSelectorProps {
  capabilities: EngineCapabilities | null;
  selectedFormat: OutputFormatId;
  selectedStream: AudioStreamInfo | undefined;
  containerFormatName: string;
  onSelectFormat: (format: OutputFormatId) => void;
  disabled?: boolean;
}

export function FormatSelector({
  capabilities,
  selectedFormat,
  selectedStream,
  containerFormatName,
  onSelectFormat,
  disabled = false,
}: FormatSelectorProps) {
  const formats = getAvailableOutputFormats(capabilities);
  const copyPlan = getOriginalAudioCopyPlan(selectedStream, containerFormatName);
  const decoderMissing = selectedStream ? !selectedStream.decoderAvailable : false;

  return (
    <div className="sonora-surface rounded-2xl p-5 sm:p-6" data-testid="format-selector">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-display text-sm font-semibold text-white">Output Format</h3>
          <p className="text-xs text-slate-400">
            Only formats with compiled encoders in the active WebAssembly core are shown.
          </p>
        </div>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {formats.map((fmt) => {
          const isSelected = fmt.id === selectedFormat;
          const isOriginal = fmt.id === 'original';
          const isFmtDisabled = disabled || (!isOriginal && decoderMissing);

          const modeBadge =
            fmt.mode === 'stream-copy'
              ? { label: 'Mode A · No Re-encode', cls: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/25' }
              : fmt.mode === 'lossless'
                ? { label: 'Mode B · Lossless', cls: 'bg-sky-500/15 text-sky-300 border-sky-500/25' }
                : { label: 'Mode C · Lossy', cls: 'bg-violet-500/15 text-violet-300 border-violet-500/25' };

          return (
            <button
              key={fmt.id}
              type="button"
              disabled={isFmtDisabled}
              data-testid={`format-option-${fmt.id}`}
              aria-pressed={isSelected}
              onClick={() => onSelectFormat(fmt.id)}
              className={`group relative flex cursor-pointer flex-col justify-between rounded-xl border p-3.5 text-left transition-all ${
                isSelected
                  ? 'border-indigo-400/70 bg-indigo-500/15 ring-1 ring-indigo-400/35'
                  : isOriginal
                    ? 'border-emerald-500/25 bg-emerald-500/[0.04] hover:border-emerald-400/45 hover:bg-emerald-500/[0.08]'
                    : 'border-white/[0.08] bg-white/[0.025] hover:border-white/20 hover:bg-white/[0.05]'
              } disabled:cursor-not-allowed disabled:opacity-45`}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {isOriginal ? (
                      <ShieldCheck className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                    ) : fmt.mode === 'lossless' ? (
                      <Sparkles className="h-4 w-4 text-sky-400" aria-hidden="true" />
                    ) : (
                      <Waves className="h-4 w-4 text-indigo-300" aria-hidden="true" />
                    )}
                    <span className="font-display text-sm font-semibold text-white">
                      {fmt.name}
                    </span>
                    {isOriginal && (
                      <span className="rounded bg-white/10 px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-200">
                        .{copyPlan.targetExtension}
                      </span>
                    )}
                  </div>
                  {isSelected && (
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-indigo-500 text-white">
                      <Check className="h-3 w-3" aria-hidden="true" />
                    </span>
                  )}
                </div>

                <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                  {isOriginal ? 'Original Audio Preserved — No Re-encoding' : fmt.shortDescription}
                </p>
              </div>

              <div className="mt-3 flex items-center justify-between gap-2">
                <span className={`inline-flex rounded-md border px-2 py-0.5 text-[10px] font-medium ${modeBadge.cls}`}>
                  {modeBadge.label}
                </span>
                <span className="truncate text-[10px] text-slate-400">{fmt.useCase.split(',')[0]}</span>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
