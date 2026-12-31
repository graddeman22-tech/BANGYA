'use client';

import React from 'react';
import { motion } from 'motion/react';

interface KineticHeadlineProps {
  text: string;
  className?: string;
  delay?: number;
}

/**
 * Editorial word-by-word masked reveal inspired by React Bits BlurText / Awwwards typography.
 */
export function KineticHeadline({ text, className = '', delay = 0 }: KineticHeadlineProps) {
  const words = text.split(' ');
  return (
    <h1 className={className} aria-label={text}>
      {words.map((word, i) => (
        <span key={`${word}-${i}`} className="inline-block overflow-hidden pb-[0.06em] align-top mr-[0.24em] last:mr-0">
          <motion.span
            className="inline-block"
            initial={{ opacity: 0, y: 28, filter: 'blur(6px)' }}
            animate={{ opacity: 1, y: 0, filter: 'blur(0px)' }}
            transition={{
              duration: 0.65,
              delay: delay + i * 0.055,
              ease: [0.22, 1, 0.36, 1],
            }}
          >
            {word}
          </motion.span>
        </span>
      ))}
    </h1>
  );
}
