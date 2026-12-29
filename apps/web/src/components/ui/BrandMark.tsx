import React from 'react';

export function BrandMark({ size = 34 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="12" fill="#C2410C" />
      <path
        d="M11 21.5C11 26.7467 15.0294 31 20 31C24.9706 31 29 26.7467 29 21.5H11Z"
        fill="#FFF7ED"
      />
      <rect x="9" y="19" width="22" height="2.6" rx="1.3" fill="#FDBA74" />
      <path
        d="M15.5 15.5C15.5 13.5 17 12.8 17 11"
        stroke="#FFF7ED"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M20 15.5C20 13 21.6 12.2 21.6 10"
        stroke="#FED7AA"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M24.5 15.5C24.5 13.5 26 12.8 26 11"
        stroke="#FFF7ED"
        strokeWidth="2"
        strokeLinecap="round"
      />
    </svg>
  );
}
