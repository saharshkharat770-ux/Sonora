import type { ReactNode } from 'react';
import { Lock, Cpu, Sparkles, Layers } from 'lucide-react';

interface HeroProps {
  children: ReactNode;
}

const HIGHLIGHTS = [
  { icon: Sparkles, label: '100% Free' },
  { icon: Cpu, label: 'Browser-Based Processing' },
  { icon: Lock, label: 'Private Media Handling' },
  { icon: Layers, label: 'Multiple Audio Formats' },
];

export function Hero({ children }: HeroProps) {
  return (
    <section id="top" className="relative overflow-hidden pb-14 pt-10 sm:pt-14">
      <div className="sonora-glow-ambient pointer-events-none absolute inset-0" aria-hidden="true" />

      <div className="relative mx-auto max-w-5xl px-4 sm:px-6">
        <div className="mx-auto max-w-3xl text-center">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-indigo-400/20 bg-indigo-500/10 px-3.5 py-1 text-xs font-medium text-indigo-200">
            <span className="h-1.5 w-1.5 rounded-full bg-indigo-400" aria-hidden="true" />
            Every sound, beautifully extracted.
          </div>

          <h1 className="font-display text-3xl font-bold tracking-tight text-white sm:text-5xl sm:leading-[1.12]">
            Your Videos. Their Sound.{' '}
            <span className="bg-gradient-to-r from-indigo-300 via-violet-300 to-sky-300 bg-clip-text text-transparent">
              No Compromise.
            </span>
          </h1>

          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
            Extract crystal-clear audio from your videos in seconds. Free, private and incredibly
            simple.
          </p>

          <ul className="mt-6 flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
            {HIGHLIGHTS.map(({ icon: Icon, label }) => (
              <li
                key={label}
                className="inline-flex items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1 text-xs font-medium text-slate-300"
              >
                <Icon className="h-3.5 w-3.5 text-indigo-400" aria-hidden="true" />
                <span>{label}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="mt-9">{children}</div>
      </div>
    </section>
  );
}
