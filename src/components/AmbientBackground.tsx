'use client';

import { usePlayerStore } from '@/store/usePlayerStore';

export default function AmbientBackground() {
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const ambientColor = usePlayerStore((s) => s.ambientColor);

  return (
    <div className="fixed inset-0 pointer-events-none z-0 overflow-hidden bg-canvas" aria-hidden="true">
      {/* Restrained atmospheric gradient (kept cheap: no blur filter, low opacity) */}
      <div
        className="absolute -top-40 left-1/4 w-[620px] h-[460px] rounded-full transition-opacity duration-700"
        style={{
          opacity: isPlaying ? 0.16 : 0.06,
          background: `radial-gradient(circle, ${ambientColor || '#C9A94D'} 0%, transparent 72%)`,
          willChange: 'opacity',
        }}
      />
      <div
        className="absolute bottom-16 -right-16 w-[480px] h-[420px] rounded-full transition-opacity duration-700"
        style={{
          opacity: isPlaying ? 0.1 : 0.04,
          background: 'radial-gradient(circle, var(--surface-hover) 0%, transparent 72%)',
          willChange: 'opacity',
        }}
      />
    </div>
  );
}
