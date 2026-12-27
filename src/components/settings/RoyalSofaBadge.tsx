import React from 'react';

interface RoyalSofaBadgeProps {
  name: string;
  role: string;
}

/**
 * Renders a baroque crimson-velvet & carved-gold royal sofa badge
 * for the creator/lead tester in the Hall of Fame modal.
 */
const RoyalSofaBadge: React.FC<RoyalSofaBadgeProps> = ({ name, role }) => {
  return (
    <div
      data-testid="introx-royal-sofa"
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: '6px',
        padding: '10px 12px 12px',
        marginBottom: '10px',
        borderRadius: '12px',
        background: 'linear-gradient(180deg, rgba(185, 28, 28, 0.14) 0%, rgba(217, 119, 6, 0.08) 100%)',
        border: '1px solid rgba(234, 179, 8, 0.35)',
      }}
    >
      <svg
        viewBox="0 0 320 170"
        width="100%"
        style={{ maxWidth: '280px', height: 'auto', display: 'block' }}
        role="img"
        aria-label={`${name} on royal red sofa`}
      >
        <defs>
          <linearGradient id="sofaGold" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fde68a" />
            <stop offset="35%" stopColor="#f59e0b" />
            <stop offset="70%" stopColor="#b45309" />
            <stop offset="100%" stopColor="#fcd34d" />
          </linearGradient>
          <linearGradient id="sofaGoldDark" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#d97706" />
            <stop offset="100%" stopColor="#78350f" />
          </linearGradient>
          <radialGradient id="sofaVelvet" cx="50%" cy="40%" r="65%">
            <stop offset="0%" stopColor="#ef4444" />
            <stop offset="55%" stopColor="#b91c1c" />
            <stop offset="100%" stopColor="#7f1d1d" />
          </radialGradient>
          <linearGradient id="sofaSeat" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#dc2626" />
            <stop offset="65%" stopColor="#991b1b" />
            <stop offset="100%" stopColor="#6b1111" />
          </linearGradient>
          <radialGradient id="sofaShadow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(0,0,0,0.48)" />
            <stop offset="100%" stopColor="rgba(0,0,0,0)" />
          </radialGradient>
        </defs>

        {/* Ground shadow */}
        <ellipse cx="160" cy="156" rx="126" ry="10" fill="url(#sofaShadow)" />

        {/* Carved cabriole legs */}
        <path
          d="M 60 132 Q 56 146 48 153 L 58 154 Q 67 146 70 132 Z"
          fill="url(#sofaGold)"
          stroke="#78350f"
          strokeWidth="1.2"
        />
        <path
          d="M 260 132 Q 264 146 272 153 L 262 154 Q 253 146 250 132 Z"
          fill="url(#sofaGold)"
          stroke="#78350f"
          strokeWidth="1.2"
        />
        <path
          d="M 96 134 Q 95 144 92 149 L 100 149 Q 103 143 104 134 Z"
          fill="url(#sofaGoldDark)"
        />
        <path
          d="M 224 134 Q 225 144 228 149 L 220 149 Q 217 143 216 134 Z"
          fill="url(#sofaGoldDark)"
        />

        {/* Baroque golden crown & top carved crest */}
        <path
          d="M 46 82 C 50 48, 86 38, 118 32 C 134 29, 144 16, 160 8 C 176 16, 186 29, 202 32 C 234 38, 270 48, 274 82 L 258 90 L 62 90 Z"
          fill="url(#sofaGold)"
          stroke="#78350f"
          strokeWidth="1.5"
        />
        {/* Crown finial jewel */}
        <circle cx="160" cy="14" r="4" fill="#fef08a" stroke="#92400e" strokeWidth="1" />
        <path
          d="M 122 33 Q 134 20 146 27 M 198 33 Q 186 20 174 27"
          fill="none"
          stroke="#fef3c7"
          strokeWidth="1.6"
          strokeLinecap="round"
        />

        {/* Arched crimson velvet backrest */}
        <path
          d="M 58 96 C 60 56, 94 46, 126 40 C 140 37, 148 27, 160 24 C 172 27, 180 37, 194 40 C 226 46, 260 56, 262 96 Z"
          fill="url(#sofaVelvet)"
          stroke="url(#sofaGold)"
          strokeWidth="3"
        />

        {/* Subtle diamond tufting lines */}
        <g stroke="rgba(69, 10, 10, 0.45)" strokeWidth="1">
          <path d="M 105 56 L 125 76 L 145 56 L 165 76 L 185 56 L 205 76 L 220 58" fill="none" />
          <path d="M 90 74 L 110 92 L 130 74 L 150 92 L 170 74 L 190 92 L 210 74 L 230 92" fill="none" />
        </g>

        {/* Tufting gold/pearl buttons */}
        {[
          [125, 58],
          [160, 50],
          [195, 58],
          [105, 75],
          [142, 74],
          [178, 74],
          [215, 75],
        ].map(([cx, cy], idx) => (
          <circle
            key={idx}
            cx={cx}
            cy={cy}
            r="2"
            fill="#fde68a"
            stroke="#7f1d1d"
            strokeWidth="0.7"
          />
        ))}

        {/* Left & Right rolled armrests (gold outer scroll + crimson top) */}
        <path
          d="M 28 118 C 22 86, 40 68, 62 74 C 72 77, 74 96, 68 118 Z"
          fill="url(#sofaGold)"
          stroke="#78350f"
          strokeWidth="1.4"
        />
        <ellipse cx="48" cy="84" rx="18" ry="10" fill="url(#sofaVelvet)" stroke="url(#sofaGold)" strokeWidth="2" />

        <path
          d="M 292 118 C 298 86, 280 68, 258 74 C 248 77, 246 96, 252 118 Z"
          fill="url(#sofaGold)"
          stroke="#78350f"
          strokeWidth="1.4"
        />
        <ellipse cx="272" cy="84" rx="18" ry="10" fill="url(#sofaVelvet)" stroke="url(#sofaGold)" strokeWidth="2" />

        {/* Seat cushion */}
        <rect
          x="56"
          y="94"
          width="208"
          height="26"
          rx="9"
          fill="url(#sofaSeat)"
          stroke="#991b1b"
          strokeWidth="1"
        />
        <path d="M 66 97 H 254" stroke="rgba(254, 202, 202, 0.25)" strokeWidth="1.5" strokeLinecap="round" />

        {/* Left & Right cylindrical bolster pillows + gold tassels */}
        <g>
          <rect x="52" y="88" width="28" height="20" rx="8" fill="url(#sofaVelvet)" stroke="#7f1d1d" strokeWidth="1" />
          <ellipse cx="56" cy="98" rx="5" ry="10" fill="#991b1b" stroke="#f59e0b" strokeWidth="1" />
          <line x1="56" y1="98" x2="56" y2="112" stroke="#fbbf24" strokeWidth="1.5" />
          <polygon points="56,111 52,122 60,122" fill="url(#sofaGold)" />
        </g>
        <g>
          <rect x="240" y="88" width="28" height="20" rx="8" fill="url(#sofaVelvet)" stroke="#7f1d1d" strokeWidth="1" />
          <ellipse cx="264" cy="98" rx="5" ry="10" fill="#991b1b" stroke="#f59e0b" strokeWidth="1" />
          <line x1="264" y1="98" x2="264" y2="112" stroke="#fbbf24" strokeWidth="1.5" />
          <polygon points="264,111 260,122 268,122" fill="url(#sofaGold)" />
        </g>

        {/* Ornate carved gold front apron */}
        <path
          d="M 42 118 Q 160 124 278 118 L 272 135 Q 210 132 180 142 Q 160 149 140 142 Q 110 132 48 135 Z"
          fill="url(#sofaGold)"
          stroke="#78350f"
          strokeWidth="1.4"
        />
        <circle cx="160" cy="133" r="6" fill="url(#sofaGoldDark)" stroke="#fef08a" strokeWidth="1" />

        {/* Introx nameplate badge right on the royal sofa */}
        <rect
          x="108"
          y="94"
          width="104"
          height="24"
          rx="12"
          fill="rgba(24, 10, 12, 0.86)"
          stroke="url(#sofaGold)"
          strokeWidth="1.8"
        />
        <text
          x="160"
          y="110"
          textAnchor="middle"
          fill="#fef08a"
          fontSize="13"
          fontWeight="800"
          fontFamily="Inter, system-ui, sans-serif"
          letterSpacing="0.5"
        >
          {name}
        </text>
      </svg>

      <div style={{ fontSize: '0.78em', fontWeight: 700, color: 'var(--accent)', letterSpacing: '0.02em' }}>
        {name} — {role}
      </div>
    </div>
  );
};

export default RoyalSofaBadge;
