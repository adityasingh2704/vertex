'use client';

import React from 'react';

interface VertexLogoProps {
  variant?: 'white' | 'dark' | 'auto';
  className?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showSubtitle?: boolean;
  subtitleText?: string;
  iconOnly?: boolean;
}

export function VertexLogo({
  variant = 'auto',
  className = '',
  size = 'md',
  showSubtitle = false,
  subtitleText = 'AI-Proctored Examination Platform',
  iconOnly = false,
}: VertexLogoProps) {
  const heights = {
    xs: 'h-6',
    sm: 'h-8',
    md: 'h-10',
    lg: 'h-12',
    xl: 'h-16',
  };

  const isWhite = variant === 'white';
  const isDark = variant === 'dark';

  return (
    <div className={`inline-flex flex-col items-center justify-center text-center select-none ${className}`}>
      <div className="flex items-center justify-center">
        <svg
          viewBox={iconOnly ? "0 0 46 48" : "0 0 200 48"}
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={`${heights[size]} w-auto select-none overflow-visible`}
          aria-label="VERTEX"
        >
          <defs>
            <linearGradient id="vertex_left_grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#5B45FF" />
              <stop offset="100%" stopColor="#4F46E5" />
            </linearGradient>
            <linearGradient id="vertex_right_grad" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#00D2FF" />
              <stop offset="100%" stopColor="#06B6D4" />
            </linearGradient>
          </defs>

          {/* Left Wing (Purple / Royal Indigo) */}
          <polygon
            points="2,6 18,17 21,44"
            fill="url(#vertex_left_grad)"
          />

          {/* Right Wing (Cyan / Turquoise) */}
          <polygon
            points="25,17 41,6 23,44"
            fill="url(#vertex_right_grad)"
          />

          {/* Wordmark ERTEX — Even, natural kerning matching E to R spacing */}
          {!iconOnly && (
            <text
              x="45"
              y="42"
              fontFamily="'Inter', 'Montserrat', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
              fontWeight="900"
              fontSize="43"
              letterSpacing="-0.5px"
              className={
                isWhite
                  ? 'fill-white'
                  : isDark
                  ? 'fill-[#000000]'
                  : 'fill-[#000000] dark:fill-white'
              }
              fill={isWhite ? '#FFFFFF' : isDark ? '#000000' : undefined}
            >
              ERTEX
            </text>
          )}
        </svg>
      </div>

      {showSubtitle && (
        <span
          className={`text-[11px] font-medium tracking-wide mt-1.5 text-center block ${
            isWhite
              ? 'text-white/70'
              : isDark
              ? 'text-slate-500'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {subtitleText}
        </span>
      )}
    </div>
  );
}

export default VertexLogo;
