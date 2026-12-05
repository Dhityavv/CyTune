'use client';

import React, { useMemo } from 'react';
import { LyricsLine } from '@/types/music';

export interface LyricLineRendererProps {
  line: LyricsLine;
  index: number;
  isActive: boolean;
  isPast?: boolean;
  currentTime: number;
  nextStartTime?: number;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
  /** True when the playhead is currently in an instrumental gap after this line. */
  isInstrumental?: boolean;
}

const INSTRUMENTAL_GAP_THRESHOLD = 2.0; // seconds

export const LyricLineRenderer = React.memo(function LyricLineRenderer({
  line,
  isActive,
  isPast = false,
  currentTime,
  className = '',
  size = 'md',
  isInstrumental = false,
}: LyricLineRendererProps) {
  const hasWordTimestamps = Boolean(line.words && line.words.length > 0);

  const fontClasses =
    size === 'lg'
      ? 'text-2xl sm:text-3xl lg:text-4xl font-extrabold leading-tight tracking-tight gap-x-2.5 sm:gap-x-3 gap-y-2'
      : size === 'sm'
      ? 'text-sm sm:text-base font-bold leading-snug gap-x-1.5 gap-y-1'
      : 'text-lg sm:text-xl font-bold leading-snug gap-x-2 gap-y-1.5';

  // Visual gap before this line when previous section was instrumental
  const gapBeforeMs = line.gapBefore ?? 0;
  const hasLargeGap = gapBeforeMs >= INSTRUMENTAL_GAP_THRESHOLD;

  // Helper to build the base wrapper classes
  const baseWrapper = `flex flex-wrap items-baseline transition-all duration-500 ease-out select-none ${fontClasses} ${className}`;

  // 1. If line has real millisecond word timestamps
  if (hasWordTimestamps && line.words) {
    return (
      <p
        className={baseWrapper}
        style={{
          // Add extra top margin when this line follows a long instrumental gap
          marginTop: hasLargeGap && !isPast ? `${Math.min(gapBeforeMs * 40, 120)}px` : 0,
        }}
      >
        {line.words.map((w, wIdx) => {
          const isWordSung = isActive ? currentTime >= w.time : isPast;

          // Determine word color/intensity
          let wordClass: string;
          if (isInstrumental) {
            // Instrumental: gray, subtle idle pulse
            wordClass = `inline-block transition-all duration-300 ease-out text-white/30 font-medium animate-[pulse_3s_cubic-bezier(0.4,0,0.6,1)_infinite]`;
          } else if (isActive && isWordSung) {
            wordClass = 'inline-block transition-all duration-200 ease-out text-white font-black drop-shadow-[0_2px_12px_rgba(255,255,255,0.55)] scale-[1.02]';
          } else if (isActive && !isWordSung) {
            wordClass = 'inline-block transition-all duration-200 ease-out text-white/55 font-bold';
          } else if (isPast) {
            wordClass = 'inline-block transition-all duration-200 ease-out text-white/25';
          } else {
            wordClass = 'inline-block transition-all duration-200 ease-out text-white/40';
          }

          return (
            <span key={wIdx} className={wordClass}>
              {w.text}
            </span>
          );
        })}
      </p>
    );
  }

  // 2. Standard Line-Synced LRC (95% of tracks):
  // When active and not instrumental: crisp white glow.
  // When active but instrumental: gray with idle pulse.
  // When past: dim gray.
  // When upcoming: soft gray.
  let lineClass: string;
  const lineStyle: React.CSSProperties = {};

  if (isInstrumental) {
    lineClass = `transition-all duration-500 ease-out text-white/35 font-medium animate-[pulse_4s_cubic-bezier(0.4,0,0.6,1)_infinite]`;
    lineStyle.marginTop = hasLargeGap && !isPast ? `${Math.min(gapBeforeMs * 40, 120)}px` : 0;
  } else if (isActive) {
    lineClass = `transition-all duration-500 ease-out text-white font-extrabold sm:font-black drop-shadow-[0_2px_16px_rgba(255,255,255,0.45)]`;
  } else if (isPast) {
    lineClass = `transition-all duration-500 ease-out text-white/25 font-medium`;
  } else {
    lineClass = `transition-all duration-500 ease-out text-white/40 font-semibold`;
  }

  return (
    <p className={`${baseWrapper} ${lineClass}`} style={lineStyle}>
      {line.text}
    </p>
  );
});

LyricLineRenderer.displayName = 'LyricLineRenderer';
