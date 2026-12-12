import { AudioLines } from 'lucide-react';

export function Footer() {
  return (
    <footer className="border-t border-white/[0.06] bg-[#06070b] py-10">
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 px-4 sm:flex-row sm:items-center sm:px-6">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-400/25 bg-indigo-500/15 text-indigo-300">
            <AudioLines className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <div className="font-display text-sm font-semibold text-white">SONORA</div>
            <div className="text-xs text-slate-400">Every sound, beautifully extracted.</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-5 text-xs text-slate-400">
          <a href="#top" className="hover:text-white">
            Home
          </a>
          <a href="#how-it-works" className="hover:text-white">
            How It Works
          </a>
          <a href="#supported-formats" className="hover:text-white">
            Supported Formats
          </a>
          <a href="#about" className="hover:text-white">
            Privacy &amp; Licenses
          </a>
        </div>

        <div className="text-xs text-slate-500">
          100% Free · Client-Side FFmpeg.wasm · GPL-2.0-or-later Core
        </div>
      </div>
    </footer>
  );
}
