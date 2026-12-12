import { useEffect, useRef, useState } from 'react';
import { Loader2, Pause, Play, Volume2, VolumeX, AlertCircle } from 'lucide-react';
import { ffmpegService } from '../services/ffmpegService';
import { formatDuration } from '../utils/formatDuration';

interface AudioPlayerProps {
  src: string;
  mimeType: string;
  extension: string;
  sourceBlob: Blob;
  expectedDurationSec: number | null;
  title: string;
}

const SPEED_OPTIONS = [0.75, 1, 1.25, 1.5, 2];

export function AudioPlayer({
  src,
  mimeType,
  extension,
  sourceBlob,
  expectedDurationSec,
  title,
}: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);
  const [fallbackUrl, setFallbackUrl] = useState<string | null>(null);
  const [isDecodingFallback, setIsDecodingFallback] = useState(false);
  const [playbackUnsupported, setPlaybackUnsupported] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState<number>(expectedDurationSec ?? 0);
  const [volume, setVolume] = useState(1);
  const [isMuted, setIsMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [playError, setPlayError] = useState<string | null>(null);

  const activeSrc = fallbackUrl ?? src;

  useEffect(() => {
    return () => {
      if (fallbackUrl) {
        URL.revokeObjectURL(fallbackUrl);
      }
    };
  }, [fallbackUrl]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio) return;
    setPlayError(null);

    if (audio.paused) {
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        setPlaybackUnsupported(true);
        setPlayError('Browser could not decode this container natively for inline preview.');
      }
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  };

  const handleDecodePreview = async () => {
    setIsDecodingFallback(true);
    setPlayError(null);
    try {
      const ab = await sourceBlob.arrayBuffer();
      const wavBuffer = await ffmpegService.decodeForPreview(
        `prev_${Date.now()}`,
        ab,
        extension,
      );
      if (fallbackUrl) {
        URL.revokeObjectURL(fallbackUrl);
      }
      const wavBlob = new Blob([wavBuffer], { type: 'audio/wav' });
      const url = URL.createObjectURL(wavBlob);
      setFallbackUrl(url);
      setPlaybackUnsupported(false);
    } catch (err) {
      setPlayError(
        err instanceof Error ? err.message : 'Unable to decode preview buffer.',
      );
    } finally {
      setIsDecodingFallback(false);
    }
  };

  const effectiveDuration = Number.isFinite(duration) && duration > 0 ? duration : expectedDurationSec ?? 0;

  return (
    <div className="sonora-card rounded-xl p-4" data-testid="audio-preview-player">
      <audio
        ref={audioRef}
        src={activeSrc}
        preload="metadata"
        onLoadedMetadata={(e) => {
          const el = e.currentTarget;
          if (Number.isFinite(el.duration) && el.duration > 0) {
            setDuration(el.duration);
          }
          el.volume = isMuted ? 0 : volume;
          el.playbackRate = playbackRate;
        }}
        onTimeUpdate={(e) => setCurrentTime(e.currentTarget.currentTime)}
        onEnded={() => setIsPlaying(false)}
        onPause={() => setIsPlaying(false)}
        onPlay={() => setIsPlaying(true)}
        onError={() => {
          setIsPlaying(false);
          setPlaybackUnsupported(true);
        }}
      />

      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-medium text-slate-400">Preview Extracted Audio</div>
          <div className="truncate text-sm font-semibold text-white" title={title}>
            {title}
          </div>
        </div>

        <div className="flex items-center gap-1" role="group" aria-label="Playback speed">
          {SPEED_OPTIONS.map((rate) => (
            <button
              key={rate}
              type="button"
              onClick={() => {
                setPlaybackRate(rate);
                if (audioRef.current) audioRef.current.playbackRate = rate;
              }}
              className={`cursor-pointer rounded-md px-2 py-0.5 font-mono text-[11px] transition-colors ${
                playbackRate === rate
                  ? 'bg-indigo-500/25 text-indigo-200 border border-indigo-400/35'
                  : 'text-slate-400 hover:bg-white/[0.06] hover:text-slate-200'
              }`}
            >
              {rate}x
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={togglePlay}
          aria-label={isPlaying ? 'Pause audio preview' : 'Play audio preview'}
          data-testid="audio-play-btn"
          className="flex h-10 w-10 shrink-0 cursor-pointer items-center justify-center rounded-full bg-indigo-500 text-white shadow-md transition-all hover:bg-indigo-400 active:scale-95"
        >
          {isPlaying ? (
            <Pause className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Play className="ml-0.5 h-4 w-4" aria-hidden="true" />
          )}
        </button>

        <div className="flex min-w-[180px] flex-1 items-center gap-2.5">
          <span className="w-11 text-right font-mono text-xs text-slate-300" data-testid="audio-current-time">
            {formatDuration(currentTime)}
          </span>
          <input
            type="range"
            aria-label="Seek audio position"
            min={0}
            max={effectiveDuration > 0 ? effectiveDuration : 1}
            step={0.05}
            value={Math.min(currentTime, effectiveDuration || 1)}
            onChange={(e) => {
              const next = Number.parseFloat(e.target.value);
              setCurrentTime(next);
              if (audioRef.current) {
                audioRef.current.currentTime = next;
              }
            }}
            className="h-1.5 flex-1 cursor-pointer accent-indigo-400"
          />
          <span className="w-11 font-mono text-xs text-slate-400" data-testid="audio-total-duration">
            {formatDuration(effectiveDuration || null)}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label={isMuted ? 'Unmute audio preview' : 'Mute audio preview'}
            onClick={() => {
              const nextMuted = !isMuted;
              setIsMuted(nextMuted);
              if (audioRef.current) {
                audioRef.current.volume = nextMuted ? 0 : volume;
              }
            }}
            className="cursor-pointer rounded-lg p-1.5 text-slate-300 transition-colors hover:bg-white/[0.06] hover:text-white"
          >
            {isMuted || volume === 0 ? (
              <VolumeX className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Volume2 className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
          <input
            type="range"
            aria-label="Audio volume"
            min={0}
            max={1}
            step={0.05}
            value={isMuted ? 0 : volume}
            onChange={(e) => {
              const nextVol = Number.parseFloat(e.target.value);
              setVolume(nextVol);
              setIsMuted(nextVol === 0);
              if (audioRef.current) {
                audioRef.current.volume = nextVol;
              }
            }}
            className="h-1.5 w-20 cursor-pointer accent-indigo-400"
          />
        </div>
      </div>

      {(playbackUnsupported || playError) && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          <span className="inline-flex items-center gap-1.5">
            <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            {playError ??
              `Browser <audio> cannot natively play .${extension} (${mimeType}). Your download file remains intact.`}
          </span>
          <button
            type="button"
            disabled={isDecodingFallback}
            onClick={handleDecodePreview}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-amber-300/30 bg-amber-400/15 px-2.5 py-1 text-xs font-medium text-amber-100 hover:bg-amber-400/25 disabled:opacity-50"
          >
            {isDecodingFallback && <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />}
            <span>Decode Temporary Preview</span>
          </button>
        </div>
      )}
    </div>
  );
}
