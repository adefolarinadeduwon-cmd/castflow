import React from "react";
export function Waves() {
  return (
    <svg
      className="waves"
      viewBox="0 0 900 360"
      preserveAspectRatio="none"
      aria-hidden
    >
      <defs>
        <linearGradient id="tide">
          <stop stopColor="#16ffe0" />
          <stop offset=".45" stopColor="#039f93" />
          <stop offset="1" stopColor="#2effd2" />
        </linearGradient>
      </defs>
      {Array.from({ length: 48 }, (_, i) => {
        const t = i / 47;
        return (
          <path
            key={i}
            fill="none"
            stroke="url(#tide)"
            strokeWidth=".85"
            opacity={0.66 - 0.56 * t}
            d={`M-5 ${109 + t * 161} C 154 ${58 + t * 340} 233 ${315 - t * 142} 454 ${241 + t * 45} S 776 ${38 + 340 * t} 912 ${143 + 72 * t}`}
          />
        );
      })}
      {Array.from({ length: 31 }, (_, i) => (
        <path
          key={i}
          fill="none"
          stroke="#0ee7cc"
          opacity={0.08 + i * 0.006}
          strokeWidth=".75"
          d={`M-10 ${220 + i * 2} Q 90 ${66 + i * 7} 321 ${229 + i * 2} T 921 ${71 + i * 4}`}
        />
      ))}
    </svg>
  );
}
