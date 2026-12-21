import React from 'react';

export default function ProgressRing({
  percent = 0,
  size = 132,
  stroke = 11,
  label = 'Overall',
  sublabel = '',
}) {
  const clamped = Math.max(0, Math.min(100, Number(percent) || 0));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (clamped / 100) * circumference;

  return (
    <div style={{ position: 'relative', width: size, height: size, flexShrink: 0 }}>
      <svg width={size} height={size} style={{ transform: 'rotate(-90deg)' }}>
        <defs>
          <linearGradient id="sakuraRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#e7adb9" />
            <stop offset="100%" stopColor="#bc6277" />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#f4dce1"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="url(#sakuraRingGrad)"
          strokeWidth={stroke}
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          strokeLinecap="round"
          style={{ transition: 'stroke-dashoffset 650ms cubic-bezier(0.22, 1, 0.36, 1)' }}
        />
      </svg>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          textAlign: 'center',
        }}
      >
        <span
          className="font-display"
          style={{ fontSize: size * 0.22, fontWeight: 700, lineHeight: 1.05, color: 'var(--ink-900)' }}
        >
          {clamped}%
        </span>
        {label && (
          <span style={{ fontSize: '0.72rem', color: 'var(--ink-500)', marginTop: 3 }}>
            {label}
          </span>
        )}
        {sublabel && (
          <span style={{ fontSize: '0.67rem', color: 'var(--ink-400)' }}>{sublabel}</span>
        )}
      </div>
    </div>
  );
}
