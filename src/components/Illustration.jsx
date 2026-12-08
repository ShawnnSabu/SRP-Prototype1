import React from 'react';

// Friendly flat-style illustrations for each vocabulary item.
// `variant="illustration"` renders a high-contrast line-art-like version
// (used in Round 2 for visual generalization / exemplar swap).
export default function Illustration({ id, variant = 'photo', title }) {
  const line = variant === 'illustration';
  return (
    <div className="illu-wrap">
      <svg
        viewBox="0 0 120 120"
        role="img"
        aria-label={title || id}
        className={`illustration ${line ? 'illustration-line' : ''}`}
        preserveAspectRatio="xMidYMid meet"
      >
        {renderArt(id, line)}
      </svg>
      {!line && (
        // Optional drop-in photo: place public/assets/<id>.png to override the vector.
        <img
          className="illu-custom"
          src={`/assets/${id}.png`}
          alt=""
          aria-hidden="true"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
        />
      )}
    </div>
  );
}

function renderArt(id, line) {
  const stroke = '#1E293B';
  const lineProps = line
    ? { fill: '#FFFDF7', stroke, strokeWidth: 4, strokeLinejoin: 'round', strokeLinecap: 'round' }
    : {};
  const L = (props) => (line ? { ...props, ...lineProps } : props);

  switch (id) {
    case 'apple':
      return (
        <g>
          <path d="M60 40 C44 30 26 40 26 62 C26 88 44 106 60 106 C76 106 94 88 94 62 C94 40 76 30 60 40 Z" {...L({ fill: '#E4572E' })} />
          {!line && <ellipse cx="45" cy="58" rx="8" ry="13" fill="#FF9B85" opacity="0.6" transform="rotate(-20 45 58)" />}
          <path d="M60 42 C56 32 56 24 62 16" stroke="#5B3A1E" strokeWidth="6" fill="none" strokeLinecap="round" />
          <path d="M62 24 C74 14 92 18 96 30 C84 40 68 36 62 24 Z" {...L({ fill: '#3FA34D' })} />
        </g>
      );
    case 'mango':
      return (
        <g>
          <path d="M30 70 C24 48 40 30 62 30 C86 30 100 50 96 72 C92 94 72 104 54 100 C38 96 34 84 30 70 Z" {...L({ fill: '#F5A623' })} />
          {!line && <ellipse cx="48" cy="52" rx="10" ry="6" fill="#FFD98A" opacity="0.7" transform="rotate(-25 48 52)" />}
          <path d="M62 30 C64 20 72 14 82 12" stroke="#6B4A1B" strokeWidth="5" fill="none" strokeLinecap="round" />
        </g>
      );
    case 'banana':
      return (
        <g>
          <path d="M22 44 C30 82 66 94 92 68 C97 63 101 58 103 52 C95 84 60 102 36 84 C26 77 22 62 22 44 Z" {...L({ fill: '#F2C94C' })} />
          <path d="M22 44 C30 82 66 94 92 68" stroke={line ? stroke : '#D4A91A'} strokeWidth={line ? 4 : 3} fill="none" strokeLinecap="round" />
        </g>
      );
    case 'ball':
      return (
        <g>
          <circle cx="60" cy="64" r="40" {...L({ fill: '#3D7DE0' })} />
          <path d="M60 24 C46 46 46 82 60 104" stroke={line ? stroke : '#FFFFFF'} strokeWidth="5" fill="none" />
          <path d="M20 64 C40 52 80 52 100 64" stroke={line ? stroke : '#FFFFFF'} strokeWidth="5" fill="none" />
          {!line && <circle cx="41" cy="45" r="6" fill="#FFFFFF" opacity="0.7" />}
        </g>
      );
    case 'cat':
      return (
        <g>
          <path d="M30 46 L26 16 L52 34 Z" {...L({ fill: '#8E6CC9' })} />
          <path d="M90 46 L94 16 L68 34 Z" {...L({ fill: '#8E6CC9' })} />
          {!line && <path d="M35 40 L34 26 L46 36 Z" fill="#F7B8D0" />}
          {!line && <path d="M85 40 L86 26 L74 36 Z" fill="#F7B8D0" />}
          <circle cx="60" cy="68" r="38" {...L({ fill: '#A98BE0' })} />
          <circle cx="46" cy="62" r="6" fill={stroke} />
          <circle cx="74" cy="62" r="6" fill={stroke} />
          <path d="M54 80 Q60 86 66 80" stroke={stroke} strokeWidth="4" fill="none" strokeLinecap="round" />
          <circle cx="60" cy="74" r="5" fill={line ? stroke : '#F28DA8'} />
          <path d="M26 70 L8 66 M26 78 L8 80 M94 70 L112 66 M94 78 L112 80" stroke={stroke} strokeWidth="3" strokeLinecap="round" />
        </g>
      );
    case 'dog':
      return (
        <g>
          <ellipse cx="32" cy="62" rx="12" ry="27" {...L({ fill: '#8A5A32' })} />
          <ellipse cx="88" cy="62" rx="12" ry="27" {...L({ fill: '#8A5A32' })} />
          <circle cx="60" cy="62" r="34" {...L({ fill: '#C98A5B' })} />
          <ellipse cx="60" cy="84" rx="20" ry="15" {...L({ fill: '#E9C6A8' })} />
          <circle cx="60" cy="78" r="7" fill={stroke} />
          <circle cx="48" cy="54" r="5" fill={stroke} />
          <circle cx="72" cy="54" r="5" fill={stroke} />
          <path d="M52 92 Q60 98 68 92" stroke={stroke} strokeWidth="4" fill="none" strokeLinecap="round" />
          <path d="M60 84 L60 90" stroke={stroke} strokeWidth="3" strokeLinecap="round" />
        </g>
      );
    case 'car':
      return (
        <g>
          <path d="M36 60 L46 40 L78 40 L88 60 Z" {...L({ fill: '#63C7BC' })} />
          <rect x="15" y="58" width="90" height="30" rx="10" {...L({ fill: '#2F9E8F' })} />
          {!line && <rect x="50" y="44" width="16" height="13" rx="3" fill="#E7FBFF" />}
          {!line && <rect x="70" y="44" width="8" height="13" rx="2" fill="#E7FBFF" />}
          <circle cx="40" cy="90" r="11" fill={stroke} />
          <circle cx="40" cy="90" r="5" fill={line ? '#FFFDF7' : '#CBD5E1'} />
          <circle cx="82" cy="90" r="11" fill={stroke} />
          <circle cx="82" cy="90" r="5" fill={line ? '#FFFDF7' : '#CBD5E1'} />
        </g>
      );
    case 'water':
      return (
        <g>
          <path d="M60 14 C44 40 34 54 34 70 C34 88 46 100 60 100 C74 100 86 88 86 70 C86 54 76 40 60 14 Z" {...L({ fill: '#4AA8D8' })} />
          <path d="M44 72 C50 64 58 66 60 60 C62 66 70 64 76 72" stroke={line ? stroke : '#CDEBFA'} strokeWidth="4" fill="none" strokeLinecap="round" />
          {!line && <circle cx="50" cy="56" r="5" fill="#CDEBFA" opacity="0.8" />}
        </g>
      );
    case 'elephant':
      return (
        <g>
          <ellipse cx="32" cy="60" rx="18" ry="28" {...L({ fill: '#9AAEC4' })} />
          <ellipse cx="88" cy="60" rx="18" ry="28" {...L({ fill: '#9AAEC4' })} />
          <circle cx="60" cy="58" r="30" {...L({ fill: '#7C8FA8' })} />
          <path d="M60 80 C60 94 56 101 48 104" stroke={line ? stroke : '#7C8FA8'} strokeWidth="14" fill="none" strokeLinecap="round" />
          <circle cx="48" cy="52" r="5" fill={stroke} />
          <circle cx="72" cy="52" r="5" fill={stroke} />
          <path d="M46 96 C44 104 50 108 54 106" stroke={line ? stroke : '#F1F5F9'} strokeWidth="4" fill="none" strokeLinecap="round" />
        </g>
      );
    case 'tree':
      return (
        <g>
          <rect x="54" y="62" width="14" height="46" rx="4" {...L({ fill: '#8A5A32' })} />
          <circle cx="42" cy="52" r="22" {...L({ fill: '#3FA34D' })} />
          <circle cx="78" cy="52" r="22" {...L({ fill: '#3FA34D' })} />
          <circle cx="60" cy="36" r="26" {...L({ fill: '#4FBF5E' })} />
          <circle cx="60" cy="58" r="24" {...L({ fill: '#3FA34D' })} />
        </g>
      );
    default:
      return <circle cx="60" cy="60" r="40" {...L({ fill: '#94A3B8' })} />;
  }
}
