import { AudioLines, ShieldCheck } from 'lucide-react';

function GitHubMark() {
  return (
    <svg viewBox="0 0 16 16" className="h-3.5 w-3.5 fill-current" aria-hidden="true">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27s1.36.09 2 .27c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8Z" />
    </svg>
  );
}

interface NavbarProps {
  onResetHome?: () => void;
}

export function Navbar({ onResetHome }: NavbarProps) {
  const githubRepoUrl = import.meta.env.VITE_GITHUB_URL?.trim();

  return (
    <header className="sticky top-0 z-40 border-b border-white/[0.06] bg-[#07080d]/80 backdrop-blur-xl">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <a
          href="#top"
          onClick={onResetHome}
          className="group flex items-center gap-2.5 text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 rounded-lg px-1 py-0.5"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-500/25 via-violet-500/20 to-sky-500/20 border border-indigo-400/30 shadow-[0_0_24px_-6px_rgba(99,102,241,0.55)] transition-transform group-hover:scale-105">
            <AudioLines className="h-4.5 w-4.5 text-indigo-300" aria-hidden="true" />
          </span>
          <span className="flex flex-col leading-none">
            <span className="font-display text-base font-semibold tracking-tight text-white">
              SONORA
            </span>
            <span className="text-[10px] font-medium tracking-wider text-slate-400 uppercase">
              Audio Studio
            </span>
          </span>
        </a>

        <nav aria-label="Primary navigation" className="hidden items-center gap-7 md:flex">
          <a
            href="#top"
            className="text-sm font-medium text-slate-300 transition-colors hover:text-white"
          >
            Home
          </a>
          <a
            href="#how-it-works"
            className="text-sm font-medium text-slate-300 transition-colors hover:text-white"
          >
            How It Works
          </a>
          <a
            href="#supported-formats"
            className="text-sm font-medium text-slate-300 transition-colors hover:text-white"
          >
            Supported Formats
          </a>
          <a
            href="#about"
            className="text-sm font-medium text-slate-300 transition-colors hover:text-white"
          >
            About
          </a>
        </nav>

        <div className="flex items-center gap-3">
          <span className="hidden items-center gap-1.5 rounded-full border border-emerald-500/20 bg-emerald-500/10 px-2.5 py-1 text-xs font-medium text-emerald-300 sm:inline-flex">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            100% Local
          </span>
          {githubRepoUrl ? (
            <a
              href={githubRepoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-white/20 hover:bg-white/[0.08] hover:text-white"
            >
              <GitHubMark />
              <span>GitHub</span>
            </a>
          ) : (
            <a
              href="#open-source"
              className="inline-flex items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-white/20 hover:bg-white/[0.08] hover:text-white"
            >
              <GitHubMark />
              <span>GitHub &amp; Source</span>
            </a>
          )}
        </div>
      </div>
    </header>
  );
}
