import React, { useId } from 'react';

export function BrandMark({ size = 34 }: { size?: number }) {
  const gradId = `bangya-mark-bg-${useId().replace(/:/g, '')}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="4" y1="2" x2="36" y2="38" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EA580C" />
          <stop offset="55%" stopColor="#C2410C" />
          <stop offset="100%" stopColor="#9A3412" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="11.5" fill={`url(#${gradId})`} />
      <rect
        x="0.75"
        y="0.75"
        width="38.5"
        height="38.5"
        rx="10.75"
        stroke="#FED7AA"
        strokeOpacity="0.24"
        strokeWidth="1"
      />
      {/* Symmetrical ceramic bowl & rim */}
      <path
        d="M10.5 22.2C10.5 27.6 14.75 31.8 20 31.8C25.25 31.8 29.5 27.6 29.5 22.2H10.5Z"
        fill="#FFF7ED"
      />
      <rect x="8.8" y="19.6" width="22.4" height="2.8" rx="1.4" fill="#FDBA74" />
      <rect x="16" y="31.3" width="8" height="1.9" rx="0.95" fill="#FED7AA" />
      {/* 3 centered rising S-curve steam wisps */}
      <path
        d="M14.6 16.4C13.6 15 15.6 13.6 14.6 12"
        stroke="#FFF7ED"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
      <path
        d="M20 16.2C18.8 14.1 21.2 12 20 9.4"
        stroke="#FED7AA"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
      <path
        d="M25.4 16.4C24.4 15 26.4 13.6 25.4 12"
        stroke="#FFF7ED"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}
