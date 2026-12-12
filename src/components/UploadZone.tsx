import { useRef, type ChangeEvent, type DragEvent, type KeyboardEvent } from 'react';
import { FileAudio2, FolderPlus, Shield, UploadCloud } from 'lucide-react';

interface UploadZoneProps {
  isDragging: boolean;
  onDraggingChange: (dragging: boolean) => void;
  onFilesSelected: (files: FileList | File[]) => void;
  compact?: boolean;
  disabled?: boolean;
}

export function UploadZone({
  isDragging,
  onDraggingChange,
  onFilesSelected,
  compact = false,
  disabled = false,
}: UploadZoneProps) {
  const singleInputRef = useRef<HTMLInputElement>(null);
  const batchInputRef = useRef<HTMLInputElement>(null);

  const handleDragOver = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!disabled && !isDragging) {
      onDraggingChange(true);
    }
  };

  const handleDragLeave = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node)) return;
    onDraggingChange(false);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    onDraggingChange(false);
    if (disabled) return;
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesSelected(e.dataTransfer.files);
    }
  };

  const handleInputChange = (e: ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (files && files.length > 0) {
      onFilesSelected(files);
    }
    // Reset value so selecting the same filename again still triggers onChange
    e.target.value = '';
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (disabled) return;
    if (e.key === 'Enter' || e.key === ' ') {
      if (e.target === e.currentTarget) {
        e.preventDefault();
        singleInputRef.current?.click();
      }
    }
  };

  return (
    <div
      role="region"
      aria-label="Video file drop zone"
      tabIndex={disabled ? -1 : 0}
      onKeyDown={handleKeyDown}
      onDragOver={handleDragOver}
      onDragEnter={handleDragOver}
      onDragLeave={handleDragLeave}
      onDrop={handleDrop}
      data-testid="upload-dropzone"
      className={`sonora-surface relative rounded-2xl transition-all duration-200 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
        compact ? 'p-5' : 'p-7 sm:p-11'
      } ${
        isDragging
          ? 'border-indigo-400/70 bg-indigo-500/10 ring-2 ring-indigo-400/35'
          : 'hover:border-white/[0.15]'
      } ${disabled ? 'opacity-60 pointer-events-none' : ''}`}
    >
      {/* Intentionally omit restrictive accept filters so files with missing or unusual extensions can always be inspected */}
      <input
        ref={singleInputRef}
        type="file"
        aria-label="Choose video file"
        data-testid="video-file-input"
        className="sr-only"
        onChange={handleInputChange}
      />
      <input
        ref={batchInputRef}
        type="file"
        multiple
        aria-label="Choose multiple video files for batch extraction"
        data-testid="batch-file-input"
        className="sr-only"
        onChange={handleInputChange}
      />

      <div className="flex flex-col items-center text-center">
        <div
          className={`mb-5 flex items-center justify-center rounded-2xl border transition-transform duration-200 ${
            compact ? 'h-12 w-12' : 'h-16 w-16'
          } ${
            isDragging
              ? 'scale-105 border-indigo-400/50 bg-indigo-500/20 text-indigo-200'
              : 'border-white/10 bg-white/[0.04] text-indigo-300'
          }`}
        >
          {isDragging ? (
            <FileAudio2 className={compact ? 'h-6 w-6' : 'h-7 w-7'} aria-hidden="true" />
          ) : (
            <UploadCloud className={compact ? 'h-6 w-6' : 'h-7 w-7'} aria-hidden="true" />
          )}
        </div>

        <h2 className={`font-display font-semibold text-white ${compact ? 'text-lg' : 'text-xl sm:text-2xl'}`}>
          {isDragging ? 'Release to inspect video' : 'Drop your video here'}
        </h2>
        <p className="mt-1.5 text-sm text-slate-400">
          Extract the audio in just a few clicks.
        </p>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => singleInputRef.current?.click()}
            disabled={disabled}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-gradient-to-r from-indigo-500 to-violet-500 px-6 py-3 text-sm font-semibold text-white shadow-[0_10px_30px_-10px_rgba(99,102,241,0.75)] transition-all hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <UploadCloud className="h-4 w-4" aria-hidden="true" />
            <span>Choose Video</span>
          </button>

          <button
            type="button"
            onClick={() => batchInputRef.current?.click()}
            disabled={disabled}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm font-medium text-slate-200 transition-colors hover:border-white/20 hover:bg-white/[0.08] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FolderPlus className="h-4 w-4 text-slate-400" aria-hidden="true" />
            <span>Batch Queue</span>
          </button>
        </div>

        <p className="mt-5 inline-flex max-w-md items-center gap-2 text-xs leading-relaxed text-slate-400">
          <Shield className="h-3.5 w-3.5 shrink-0 text-emerald-400" aria-hidden="true" />
          <span>
            Select a video from your device. Your media stays on your device during processing.
          </span>
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5 text-[11px] font-mono text-slate-500">
          {['MP4', 'MKV', 'MOV', 'AVI', 'WebM', 'WMV', 'FLV', 'TS', 'MPEG', 'OGV'].map((fmt) => (
            <span key={fmt} className="rounded-md border border-white/[0.05] bg-white/[0.02] px-2 py-0.5">
              {fmt}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}
