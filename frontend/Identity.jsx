import React from "react";

export function Brand() {
  return (
    <div className="brand">
      <svg width="34" height="34" viewBox="0 0 40 40" aria-hidden="true">
        <path
          fill="currentColor"
          d="M2 14 12 4h26L28 14zm0 12 10-10h18L20 26zm0 12 10-10h8L10 38z"
        />
      </svg>
      Flow BotOps
    </div>
  );
}

// Each strand interpolates between the two outer edges of the ribbon.
const weaves = [
  [
    [-160, 105, 410, -120, 260, 620, 960, 550],
    [-160, 405, 490, -70, 410, 460, 960, 200],
  ],
  [
    [-130, 885, 495, 1030, 475, 105, 960, 30],
    [-130, 430, 430, 1070, 445, 130, 960, 325],
  ],
  [
    [-120, 560, 470, 378, 430, 1180, 950, 710],
    [-120, 1030, 360, -55, 505, 910, 950, 545],
  ],
];

export const Print = React.memo(function Print() {
  return (
    <svg
      className="print"
      viewBox="0 0 800 1000"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="ink" x1="0%" y1="0%" x2="65%" y2="100%">
          <stop stopColor="#070f24" />
          <stop offset=".55" stopColor="#0d214c" />
          <stop offset="1" stopColor="#060e21" />
        </linearGradient>
        {[
          ["#102650", "#295ed7", "#317ffd", "#203d80"],
          ["#346bef", "#86beff", "#e0efff", "#5f99ff"],
          ["#1b4ecf", "#528eff", "#4870ff", "#112d7a"],
        ].map((colors, i) => (
          <linearGradient
            key={i}
            id={"silk" + i}
            x1="0%"
            y1="0%"
            x2="100%"
            y2="0%"
          >
            {colors.map((color, n) => (
              <stop key={n} offset={n / 3} stopColor={color} />
            ))}
          </linearGradient>
        ))}
      </defs>
      <rect width="800" height="1000" fill="url(#ink)" />
      {weaves.map(([a, b], i) => (
        <g
          key={i}
          stroke={"url(#silk" + i + ")"}
          fill="none"
          strokeWidth={i === 1 ? 1.35 : 1}
        >
          {Array.from({ length: 108 }, (_, n) => {
            const t = n / 107;
            const [x, y, ...rest] = a.map((v, j) =>
              Math.round(v + (b[j] - v) * t),
            );
            return (
              <path
                key={n}
                d={"M" + x + " " + y + "C" + rest.join(" ")}
                opacity={0.18 + 0.79 * Math.pow(Math.cos(t * 3.65), 2)}
              />
            );
          })}
        </g>
      ))}
    </svg>
  );
});
