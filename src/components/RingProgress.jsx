import React from "react";

export function RingProgress({ pct = 0, size = 48, stroke = 5, color = "#157347", label }) {
  const safePct = Math.max(0, Math.min(100, Math.round(pct)));
  const r = (size - stroke * 2) / 2 + 1;
  const cx = size / 2;
  const circ = 2 * Math.PI * r;
  const dash = (safePct / 100) * circ;

  return (
    <svg
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      style={{ flexShrink: 0 }}
      role="img"
      aria-label={label ? `${label} ${safePct}%` : `${safePct}%`}
    >
      <circle cx={cx} cy={cx} r={r} fill="none" stroke="#E2E8F0" strokeWidth={stroke} />
      {safePct > 0 && (
        <circle
          cx={cx}
          cy={cx}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${dash} ${circ}`}
          transform={`rotate(-90 ${cx} ${cx})`}
        />
      )}
      <text
        x={cx}
        y={cx + 3.8}
        textAnchor="middle"
        fontSize={size <= 48 ? "10.5" : "12"}
        fontWeight="700"
        fill="#0F172A"
      >
        {safePct}%
      </text>
    </svg>
  );
}
