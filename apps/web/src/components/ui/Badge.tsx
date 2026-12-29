import React from 'react';

type BadgeVariant = 'neutral' | 'sage' | 'brand' | 'turmeric' | 'danger' | 'ink';

interface BadgeProps {
  variant?: BadgeVariant;
  children: React.ReactNode;
  className?: string;
}

const badgeStyles: Record<BadgeVariant, string> = {
  neutral: 'bg-sand text-ink-muted border border-line',
  sage: 'bg-sage-50 text-sage-700 border border-sage-100',
  brand: 'bg-brand-50 text-brand-700 border border-brand-200',
  turmeric: 'bg-turmeric-50 text-turmeric-700 border border-turmeric-100',
  danger: 'bg-red-50 text-red-700 border border-red-200',
  ink: 'bg-ink text-white border border-ink',
};

export function Badge({ variant = 'neutral', children, className = '' }: BadgeProps) {
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold tracking-tight ${badgeStyles[variant]} ${className}`}
    >
      {children}
    </span>
  );
}

export function DietDot({ dietType }: { dietType: string }) {
  const isNonVeg = dietType === 'NON_VEG';
  const color = isNonVeg ? 'border-red-700 bg-red-700' : 'border-sage-700 bg-sage-700';
  return (
    <span
      className={`inline-flex h-4 w-4 items-center justify-center rounded-[3px] border bg-white ${isNonVeg ? 'border-red-700' : 'border-sage-700'}`}
      title={dietType}
      aria-label={dietType}
    >
      <span className={`h-2 w-2 rounded-full ${color}`} />
    </span>
  );
}
