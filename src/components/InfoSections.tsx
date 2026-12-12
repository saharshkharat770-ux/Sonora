import { Cpu, FileCheck2, Lock, Sliders, Waves, Zap } from 'lucide-react';

const STEPS = [
  {
    step: '01',
    title: 'Choose or Drop Video',
    description:
      'Pick any video from your device — including MKV, MP4, MOV, AVI, WebM, TS, and files with missing or unusual extensions.',
    icon: Waves,
  },
  {
    step: '02',
    title: 'Inspect Streams Locally',
    description:
      'FFmpeg.wasm mounts your file zero-copy via WORKERFS and inspects every audio track, codec, sample rate, and channel layout.',
    icon: Sliders,
  },
  {
    step: '03',
    title: 'Preserve or Encode Cleanly',
    description:
      'Use Mode A to copy original encoded packets without re-encoding, Mode B for lossless WAV/FLAC/AIFF, or Mode C for 320 kbps MP3/AAC/Opus.',
    icon: Zap,
  },
  {
    step: '04',
    title: 'Validate, Preview & Save',
    description:
      'Every output is probed and decode-checked before presentation, then played inline and saved directly to your device.',
    icon: FileCheck2,
  },
];

const CONTAINERS = [
  { name: 'MP4 / M4V', codecs: 'AAC, MP3, AC-3, ALAC, FLAC' },
  { name: 'MKV / WebM', codecs: 'AAC, MP3, Opus, Vorbis, FLAC, AC-3, DTS' },
  { name: 'MOV / 3GP', codecs: 'AAC, PCM, ALAC, MP3' },
  { name: 'AVI / ASF / WMV', codecs: 'MP3, PCM, WMAv1/v2, AC-3' },
  { name: 'MPEG / MPG / VOB', codecs: 'MP2, MP3, AC-3, LPCM' },
  { name: 'TS / MTS / M2TS / FLV / OGV / DV', codecs: 'AAC, MP3, AC-3, Vorbis, Opus, PCM' },
];

export function InfoSections() {
  return (
    <div className="mx-auto max-w-6xl space-y-20 px-4 py-16 sm:px-6">
      <section id="how-it-works" className="scroll-mt-24">
        <div className="max-w-2xl">
          <span className="text-xs font-semibold uppercase tracking-widest text-indigo-400">
            Architecture &amp; Workflow
          </span>
          <h2 className="mt-2 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
            How SONORA extracts audio without compromise
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-400">
            Engineered to respect original audio tracks, avoid unnecessary decoding or resampling,
            and keep all media processing inside a dedicated browser Web Worker.
          </p>
        </div>

        <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {STEPS.map(({ step, title, description, icon: Icon }) => (
            <div key={step} className="sonora-surface rounded-2xl p-5">
              <div className="flex items-center justify-between">
                <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-indigo-400/20 bg-indigo-500/10 text-indigo-300">
                  <Icon className="h-4.5 w-4.5" aria-hidden="true" />
                </span>
                <span className="font-mono text-xs text-slate-500">{step}</span>
              </div>
              <h3 className="mt-4 font-display text-base font-semibold text-white">{title}</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-400">{description}</p>
            </div>
          ))}
        </div>
      </section>

      <section id="supported-formats" className="scroll-mt-24">
        <div className="grid gap-8 lg:grid-cols-2">
          <div className="sonora-surface rounded-2xl p-6">
            <span className="text-xs font-semibold uppercase tracking-widest text-indigo-400">
              Input Containers
            </span>
            <h3 className="mt-2 font-display text-xl font-bold text-white">
              Content-based format detection
            </h3>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
              SONORA inspects container headers and FFprobe streams rather than rejecting files by
              extension alone.
            </p>
            <div className="mt-5 grid gap-2.5 sm:grid-cols-2">
              {CONTAINERS.map((item) => (
                <div key={item.name} className="sonora-card rounded-xl p-3">
                  <div className="font-mono text-xs font-semibold text-white">{item.name}</div>
                  <div className="mt-1 text-[11px] text-slate-400">{item.codecs}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="sonora-surface rounded-2xl p-6">
            <span className="text-xs font-semibold uppercase tracking-widest text-sky-400">
              Output Formats
            </span>
            <h3 className="mt-2 font-display text-xl font-bold text-white">
              Three transparent quality modes
            </h3>
            <div className="mt-4 space-y-3">
              <div className="sonora-card rounded-xl p-3.5">
                <div className="text-xs font-semibold text-emerald-300">
                  Mode A · Original Stream Copy (No Re-encoding)
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  Copies encoded AAC, MP3, Opus, Vorbis, FLAC, ALAC, PCM, AC-3, or WMA packets
                  directly into a compatible container with zero generational quality loss.
                </p>
              </div>
              <div className="sonora-card rounded-xl p-3.5">
                <div className="text-xs font-semibold text-sky-300">
                  Mode B · Lossless Audio (WAV, FLAC, AIFF)
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  Preserves source sample rate, channel layout, and integer/float depth without
                  automatic noise reduction, EQ, or normalization.
                </p>
              </div>
              <div className="sonora-card rounded-xl p-3.5">
                <div className="text-xs font-semibold text-violet-300">
                  Mode C · High-Quality Lossy (MP3, M4A, AAC, OGG, OPUS)
                </div>
                <p className="mt-1 text-xs leading-relaxed text-slate-400">
                  Uses compiled libmp3lame (up to 320 kbps CBR &amp; VBR V0), AAC-LC, libvorbis,
                  and Opus encoders. Only encoders verified in the bundled WASM binary are shown.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="about" className="scroll-mt-24">
        <div className="sonora-surface rounded-2xl p-6 sm:p-8" id="open-source">
          <div className="grid gap-8 lg:grid-cols-2 lg:items-center">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
                <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Local Privacy Architecture</span>
              </div>
              <h2 className="mt-4 font-display text-2xl font-bold text-white">
                Your files stay yours.
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                Your video is processed directly in your browser. We do not upload your media to a
                conversion server.
              </p>
              <p className="mt-3 text-xs leading-relaxed text-slate-400">
                SONORA runs completely client-side with zero accounts, zero paywalls, zero usage
                quotas, and zero tracking analytics. Temporary files inside WebAssembly memory and
                object URLs are explicitly freed after each job.
              </p>
            </div>

            <div className="space-y-3">
              <div className="sonora-card rounded-xl p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <Cpu className="h-4 w-4 text-indigo-400" aria-hidden="true" />
                  <span>Honest Performance &amp; Browser Limits</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                  Throughput depends on your CPU, storage, browser, codec, and whether stream copy or
                  full re-encoding is selected. Browser WebAssembly runs inside a 32-bit address
                  space; extremely large uncompressed outputs are subject to device tab memory.
                </p>
              </div>

              <div className="sonora-card rounded-xl p-4">
                <div className="text-xs font-semibold text-white">
                  Open-Source Components &amp; Licensing
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">
                  Powered by FFmpeg 5.1.4 compiled via{' '}
                  <span className="font-mono text-slate-300">@ffmpeg/core@0.12.10</span>{' '}
                  (GPL-2.0-or-later) and{' '}
                  <span className="font-mono text-slate-300">@ffmpeg/ffmpeg@0.12.15</span> (MIT),
                  with libmp3lame, libvorbis, and React. See{' '}
                  <span className="font-mono text-slate-300">THIRD_PARTY_NOTICES.md</span> in the
                  repository for full license disclosures.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
