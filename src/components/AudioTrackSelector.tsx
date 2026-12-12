import { Check, Volume2 } from 'lucide-react';
import type { AudioStreamInfo } from '../types/media';
import {
  formatBitrate,
  formatChannels,
  formatSampleRate,
} from '../utils/formatFileSize';

interface AudioTrackSelectorProps {
  streams: AudioStreamInfo[];
  selectedIndex: number;
  onSelect: (audioIndex: number) => void;
  disabled?: boolean;
}

export function AudioTrackSelector({
  streams,
  selectedIndex,
  onSelect,
  disabled = false,
}: AudioTrackSelectorProps) {
  if (streams.length === 0) return null;

  return (
    <div className="sonora-surface rounded-2xl p-5 sm:p-6" data-testid="audio-track-selector">
      <div className="mb-3.5 flex items-center justify-between gap-3">
        <div>
          <h3 className="font-display text-sm font-semibold text-white">
            Audio Track {streams.length > 1 ? `(${streams.length} detected)` : ''}
          </h3>
          <p className="text-xs text-slate-400">
            {streams.length > 1
              ? 'Select the exact audio stream to extract. Tracks are never automatically merged.'
              : 'Detected primary audio stream ready for extraction.'}
          </p>
        </div>
      </div>

      <div className="grid gap-2.5 sm:grid-cols-2">
        {streams.map((stream) => {
          const isSelected = stream.audioIndex === selectedIndex;
          return (
            <button
              key={stream.streamIndex}
              type="button"
              disabled={disabled}
              data-testid={`track-option-${stream.audioIndex}`}
              aria-pressed={isSelected}
              onClick={() => onSelect(stream.audioIndex)}
              className={`flex cursor-pointer items-start justify-between gap-3 rounded-xl border p-3.5 text-left transition-all ${
                isSelected
                  ? 'border-indigo-400/60 bg-indigo-500/15 ring-1 ring-indigo-400/35'
                  : 'border-white/[0.08] bg-white/[0.025] hover:border-white/20 hover:bg-white/[0.05]'
              } disabled:cursor-not-allowed disabled:opacity-55`}
            >
              <div className="flex min-w-0 items-start gap-3">
                <span
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                    isSelected
                      ? 'bg-indigo-500/30 text-indigo-200'
                      : 'bg-white/[0.05] text-slate-400'
                  }`}
                >
                  <Volume2 className="h-4 w-4" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-semibold text-white">
                      Track {stream.audioIndex + 1}
                    </span>
                    {stream.language && (
                      <span className="rounded bg-white/[0.08] px-1.5 py-0.5 font-mono text-[10px] uppercase text-slate-200">
                        {stream.language}
                      </span>
                    )}
                    {stream.isDefault && (
                      <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-medium text-indigo-200">
                        Default
                      </span>
                    )}
                    {stream.isLosslessSource && (
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">
                        Lossless Source
                      </span>
                    )}
                  </div>

                  {stream.title && (
                    <div className="mt-0.5 truncate text-xs text-slate-300">{stream.title}</div>
                  )}

                  <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] text-slate-400">
                    <span className="text-slate-200">{stream.codecName.toUpperCase()}</span>
                    <span>•</span>
                    <span>{formatSampleRate(stream.sampleRate)}</span>
                    <span>•</span>
                    <span>{formatChannels(stream.channels, stream.channelLayout)}</span>
                    {stream.bitrateBps && (
                      <>
                        <span>•</span>
                        <span>{formatBitrate(stream.bitrateBps)}</span>
                      </>
                    )}
                  </div>
                </div>
              </div>

              {isSelected && (
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-500 text-white">
                  <Check className="h-3 w-3" aria-hidden="true" />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
