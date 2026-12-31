'use client';

import React, { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import { ReactLenis, useLenis } from 'lenis/react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

function ScrollTriggerSync() {
  const lenis = useLenis();
  const barRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!lenis) return;

    const onScroll = (e: { progress: number }) => {
      ScrollTrigger.update();
      if (barRef.current) {
        barRef.current.style.transform = `scaleX(${Math.max(0, Math.min(1, e.progress))})`;
      }
    };
    const offScroll = lenis.on('scroll', onScroll);

    const tickerFn = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(tickerFn);
    gsap.ticker.lagSmoothing(0);

    return () => {
      offScroll();
      gsap.ticker.remove(tickerFn);
      gsap.ticker.lagSmoothing(500, 33);
    };
  }, [lenis]);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed left-0 right-0 top-0 z-50 h-[2.5px] bg-transparent"
    >
      <div
        ref={barRef}
        className="h-full w-full origin-left bg-gradient-to-r from-brand-500 via-amber-500 to-sage-600"
        style={{ transform: 'scaleX(0)' }}
      />
    </div>
  );
}

/**
 * Provides Lenis inertial smooth scrolling synchronized with GSAP ScrollTrigger.
 * Skipped on locked full-screen workspaces (/ai) so internal panel scroll stays native.
 */
export function SmoothScrollProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isLockedAppView = pathname?.startsWith('/ai') ?? false;

  if (isLockedAppView) {
    return <>{children}</>;
  }

  return (
    <ReactLenis
      root
      options={{
        autoRaf: false,
        lerp: 0.095,
        duration: 1.05,
        smoothWheel: true,
        respectReducedMotion: true,
      }}
    >
      <ScrollTriggerSync />
      {children}
    </ReactLenis>
  );
}
