'use client';

import React, { useEffect, useState } from 'react';
import {
  Basket,
  Hub,
  Lockers,
  Padlock,
  Terrain,
  Turntable,
} from '@lucasmarkes/hairline/react';

export type BangyaHairlineName = 'hub' | 'basket' | 'lockers' | 'padlock' | 'terrain' | 'turntable';

interface HairlineFigureProps {
  name: BangyaHairlineName;
  plateColor?: string;
  intensity?: number;
  label?: string;
  className?: string;
}

const FIGURE_MAP = {
  hub: Hub,
  basket: Basket,
  lockers: Lockers,
  padlock: Padlock,
  terrain: Terrain,
  turntable: Turntable,
} as const;

/**
 * Interactive isometric SVG line figures powered by @lucasmarkes/hairline (MIT, zero deps).
 * Themed directly to BANGYA's warm culinary palette so pointer-reactive diagrams run at 60fps
 * even on 8 GB RAM laptops with integrated graphics.
 */
export function HairlineFigure({
  name,
  plateColor = '#ffffff',
  intensity = 0.6,
  label,
  className = '',
}: HairlineFigureProps) {
  const [allowPlay, setAllowPlay] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setAllowPlay(!mq.matches);
    const handler = (e: MediaQueryListEvent) => setAllowPlay(!e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const Component = FIGURE_MAP[name];

  const themeVars = {
    '--hairline-plate': plateColor,
    '--hairline-hi': '#c2410c', // BANGYA terracotta highlight
    '--hairline-edge': '#57534e', // warm stone silhouette
    '--hairline-mid': '#a8a29e', // subtle architectural line
    '--hairline-lo': '#e6ddd0', // soft linen recede
    '--hairline-stroke': '1.05',
  } as React.CSSProperties;

  return (
    <div style={themeVars} className={`w-full select-none ${className}`}>
      <Component intensity={intensity} play={allowPlay} theme="light" label={label} />
    </div>
  );
}
