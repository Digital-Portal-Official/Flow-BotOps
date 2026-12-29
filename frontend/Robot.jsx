import React from "react";
import { LockKeyhole, Workflow, ShieldCheck } from "lucide-react";

const stops = {
  shell: ["#ffffff", "#e1f5ff", "#87aff9", "#3447a7", "#102462"],
  side: ["#bcecff", "#4a7edd", "#102757", "#070e2b"],
  visor: ["#29488a", "#101d46", "#05091e", "#112b5a"],
  edge: ["#8ffdff", "#207aff", "#5161fb", "#70faff"],
  stand: ["#142756", "#3863b0", "#142858", "#050d25", "#263a74"],
  optic: ["#ffffff", "#73ffff", "#1fbaff"],
};

function Dock() {
  return (
    <g>
      {[0, 1].map((i) => (
        <g
          key={i}
          transform={
            "translate(0 " + -i * 15 + ") scale(" + (1 - i * 0.1) + " 1)"
          }
        >
          <path d="M-153 0v16a153 40 0 0 0 306 0V0" fill="url(#stand)" />
          <ellipse rx="153" ry="40" fill="#112652" stroke="#5379cd" />
          <ellipse
            rx="144"
            ry="36"
            fill="#081533"
            stroke="url(#edge)"
            strokeWidth="2"
          />
        </g>
      ))}
      <ellipse cy="-15" rx="90" ry="24" fill="url(#halo)" stroke="#3f9ffd" />
      <ellipse cy="-15" rx="53" ry="12" fill="#419dff" filter="url(#blur)" />
      <ellipse cy="-15" rx="42" ry="7" fill="#8affff" filter="url(#neon)" />
      {[-1, 0, 1].map((i) => (
        <rect
          key={i}
          x={i * 10 - 3}
          y="44"
          width="6"
          height="4"
          rx="2"
          fill="#69faff"
        />
      ))}
    </g>
  );
}

export default function Robot() {
  return (
    <svg className="machine" viewBox="0 0 640 520" aria-hidden="true">
      <defs>
        {Object.entries(stops).map(([id, list]) => (
          <linearGradient
            key={id}
            id={id}
            x1="0"
            y1="0"
            x2={id === "stand" ? "1" : ".38"}
            y2={id === "stand" ? "0" : "1"}
          >
            {list.map((color, i) => (
              <stop key={i} offset={i / (list.length - 1)} stopColor={color} />
            ))}
          </linearGradient>
        ))}
        <radialGradient id="halo">
          <stop stopColor="#3086ff" stopOpacity=".82" />
          <stop offset="1" stopColor="#2158ff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="pearl" cx=".28" cy=".2" r=".85">
          <stop stopColor="white" />
          <stop offset=".4" stopColor="#accaff" />
          <stop offset=".85" stopColor="#3059bb" />
          <stop offset="1" stopColor="#0e2861" />
        </radialGradient>
        <filter id="blur" x="-100%" y="-300%" width="300%" height="700%">
          <feGaussianBlur stdDeviation="14" />
        </filter>
        <filter id="neon" x="-120%" y="-150%" width="340%" height="400%">
          <feGaussianBlur stdDeviation="4" result="light" />
          <feMerge>
            <feMergeNode in="light" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <circle cx="320" cy="255" r="255" fill="url(#halo)" opacity=".55" />
      <g fill="none" stroke="#478fff">
        <circle cx="320" cy="241" r="196" opacity=".22" />
        <circle
          cx="320"
          cy="241"
          r="205"
          strokeDasharray="2 12"
          opacity=".48"
        />
        <ellipse
          cx="320"
          cy="248"
          rx="293"
          ry="84"
          transform="rotate(-20 320 248)"
          opacity=".45"
        />
        <ellipse
          cx="320"
          cy="248"
          rx="280"
          ry="80"
          transform="rotate(17 320 248)"
          opacity=".25"
        />
      </g>
      {[
        [128, 217],
        [509, 188],
        [247, 59],
        [97, 340],
        [550, 362],
        [435, 88],
        [543, 266],
        [168, 390],
        [56, 238],
      ].map(([cx, cy], i) => (
        <circle
          key={i}
          cx={cx}
          cy={cy}
          r={i % 3 === 0 ? 4 : 2}
          fill="#82edff"
          filter="url(#neon)"
        />
      ))}
      <g transform="translate(320 444)">
        <Dock />
      </g>
      {[
        [109, 143, LockKeyhole],
        [527, 130, ShieldCheck],
        [531, 317, Workflow],
      ].map(([x, y, Icon]) => (
        <g
          key={x}
          transform={
            "translate(" +
            x +
            " " +
            y +
            ") rotate(" +
            (x < 300 ? -12 : 12) +
            ")"
          }
        >
          <rect
            x="-30"
            y="-26"
            width="60"
            height="60"
            rx="18"
            fill="#12296a"
            stroke="#306ade"
          />
          <rect
            x="-30"
            y="-30"
            width="60"
            height="60"
            rx="18"
            fill="url(#visor)"
            stroke="#649fff"
          />
          <Icon x="-15" y="-15" size={30} strokeWidth={1.6} color="#86eaff" />
        </g>
      ))}
      <g className="hoverbot">
        <g transform="translate(320 300)">
          {[-1, 1].map((i) => (
            <g key={i} transform={"scale(" + i + " 1)"}>
              <g transform="translate(90 15) rotate(-26)">
                <rect
                  x="-19"
                  y="-30"
                  width="42"
                  height="86"
                  rx="22"
                  fill="url(#side)"
                />
                <rect
                  x="-20"
                  y="-20"
                  width="42"
                  height="65"
                  rx="21"
                  fill="url(#shell)"
                  stroke="#81bdff"
                />
                <rect
                  x="-9"
                  y="2"
                  width="5"
                  height="21"
                  rx="2.5"
                  fill="#104790"
                />
              </g>
            </g>
          ))}
          <path
            d="M-78 3Q-81-38 0-38T78 3Q65 85 0 85T-78 3"
            fill="url(#shell)"
            stroke="#9ac8ff"
            strokeWidth="2"
          />
          <path
            d="M-62 17Q0 43 62 17Q53 76 0 77T-62 17"
            fill="url(#side)"
            opacity=".36"
          />
          <circle
            cy="40"
            r="24"
            fill="#11224b"
            stroke="#bfdcff"
            strokeWidth="3"
          />
          <path
            d="M0 26l12 5v8q0 10-12 16-12-6-12-16v-8z"
            fill="#1251a5"
            stroke="#51edff"
            strokeWidth="2"
          />
          <path
            d="M-6 39l4 4 8-9"
            stroke="#baffff"
            fill="none"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </g>
        <g transform="rotate(-6 320 199)">
          <rect
            x="310"
            y="71"
            width="10"
            height="56"
            rx="5"
            fill="url(#side)"
          />
          <circle cx="315" cy="70" r="14" fill="url(#pearl)" />
          <circle cx="312" cy="67" r="8" fill="#83faff" filter="url(#neon)" />
          <rect
            x="164"
            y="162"
            width="312"
            height="86"
            rx="37"
            fill="url(#side)"
            stroke="#5098ff"
            strokeWidth="2"
          />
          <rect
            x="171"
            y="172"
            width="298"
            height="64"
            rx="30"
            fill="url(#edge)"
          />
          <rect
            x="184"
            y="110"
            width="272"
            height="193"
            rx="84"
            fill="url(#side)"
            stroke="#91e1ff"
            strokeWidth="2"
          />
          <rect
            x="188"
            y="102"
            width="263"
            height="192"
            rx="81"
            fill="url(#shell)"
            stroke="#bceaff"
            strokeWidth="2"
          />
          <path
            d="M210 146Q232 104 285 109L373 110"
            stroke="white"
            strokeWidth="5"
            fill="none"
            opacity=".77"
            strokeLinecap="round"
          />
          <rect
            x="203"
            y="136"
            width="232"
            height="144"
            rx="65"
            fill="url(#side)"
            stroke="#d6faff"
            strokeWidth="2"
          />
          <rect
            x="209"
            y="142"
            width="220"
            height="131"
            rx="59"
            fill="url(#visor)"
            stroke="#071435"
            strokeWidth="3"
          />
          <path
            d="M220 189Q236 149 275 150H368Q406 151 416 179Q330 158 220 209Z"
            fill="#92daff"
            opacity=".11"
          />
          <g filter="url(#neon)" fill="url(#optic)">
            <rect x="263" y="180" width="23" height="45" rx="12" />
            <rect x="350" y="180" width="23" height="45" rx="12" />
            <path
              d="M301 231q17 16 34 0"
              stroke="#8fffff"
              strokeWidth="5"
              fill="none"
              strokeLinecap="round"
            />
          </g>
          <path
            d="M233 243Q255 270 286 267H361"
            stroke="#3081da"
            strokeWidth="2"
            fill="none"
          />
        </g>
      </g>
    </svg>
  );
}
