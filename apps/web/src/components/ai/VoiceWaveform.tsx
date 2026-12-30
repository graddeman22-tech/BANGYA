'use client';

import React from 'react';
import type { AvatarState } from './AvatarScene3D';

export function VoiceWaveform({
  state,
  level,
}: {
  state: AvatarState;
  level: number;
}) {
  const bars = 24;
  const active = state === 'LISTENING' || state === 'SPEAKING' || state === 'THINKING';

  return (
    <div
      className="flex h-10 items-center justify-center gap-1"
      aria-label={`Voice waveform: ${state}`}
    >
      {Array.from({ length: bars }).map((_, idx) => {
        const distFromCenter = Math.abs(idx - (bars - 1) / 2) / (bars / 2);
        const envelope = 1 - distFromCenter * 0.7;
        const base = active ? 0.25 + level * 0.75 * envelope : 0.1;
        const heightPct = Math.max(12, Math.min(100, Math.round(base * 100 * (0.7 + ((idx * 37) % 10) / 20))));

        const colorClass =
          state === 'LISTENING'
            ? 'from-sky-400 to-violet-400'
            : state === 'SPEAKING'
              ? 'from-violet-400 to-fuchsia-400'
              : state === 'THINKING'
                ? 'from-indigo-400 to-sky-300'
                : state === 'SUCCESS'
                  ? 'from-emerald-400 to-cyan-300'
                  : state === 'ERROR'
                    ? 'from-amber-400 to-rose-400'
                    : 'from-violet-500/40 to-purple-500/40';

        return (
          <span
            key={idx}
            className={`w-1 rounded-full bg-gradient-to-t transition-all duration-100 ${colorClass}`}
            style={{
              height: `${heightPct}%`,
              opacity: active ? 0.95 : 0.35,
            }}
          />
        );
      })}
    </div>
  );
}
