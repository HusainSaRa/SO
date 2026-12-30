import React from 'react';
import { Country } from '../types';

interface CountryFlagProps {
  country: Country;
  className?: string;
}

export const CountryFlag: React.FC<CountryFlagProps> = ({
  country,
  className = 'h-3.5 w-5',
}) => {
  if (country === 'OMAN') {
    return (
      <svg
        viewBox="0 0 24 16"
        className={`shrink-0 rounded-[2px] ring-1 ring-black/15 ${className}`}
        aria-label="Oman flag"
        role="img"
      >
        {/* Right 3 horizontal stripes */}
        <rect x="0" y="0" width="24" height="5.34" fill="#FFFFFF" />
        <rect x="0" y="5.33" width="24" height="5.34" fill="#DB161B" />
        <rect x="0" y="10.66" width="24" height="5.34" fill="#008000" />
        {/* Left vertical red stripe */}
        <rect x="0" y="0" width="7" height="16" fill="#DB161B" />
        {/* Minimal white emblem mark */}
        <path
          d="M2.2 3.2l2.6 2.6M4.8 3.2L2.2 5.8M3.5 2.4v3.8"
          stroke="#FFFFFF"
          strokeWidth="0.85"
          strokeLinecap="round"
        />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 24 16"
      className={`shrink-0 rounded-[2px] ring-1 ring-black/15 ${className}`}
      aria-label="UAE flag"
      role="img"
    >
      {/* Right 3 horizontal stripes */}
      <rect x="0" y="0" width="24" height="5.34" fill="#00732F" />
      <rect x="0" y="5.33" width="24" height="5.34" fill="#FFFFFF" />
      <rect x="0" y="10.66" width="24" height="5.34" fill="#000000" />
      {/* Left vertical red stripe */}
      <rect x="0" y="0" width="6.5" height="16" fill="#EF3340" />
    </svg>
  );
};
