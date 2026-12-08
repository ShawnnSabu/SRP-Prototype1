import React from 'react';

// "Appu" (അപ്പു) — a friendly Kerala elephant mascot.
// Moods: idle | wave | clap | dance | listen | celebrate
export default function Appu({ mood = 'idle', size = 150, className = '' }) {
  return (
    <div className={`appu appu-${mood} ${className}`} style={{ width: size, height: size }} aria-hidden="true">
      <svg viewBox="0 0 180 180">
        <ellipse cx="90" cy="168" rx="52" ry="9" fill="#1E293B" opacity="0.08" />
        <ellipse cx="90" cy="130" rx="46" ry="36" fill="#8FA3BC" stroke="#1E293B" strokeWidth="4" />
        <ellipse cx="52" cy="72" rx="19" ry="28" fill="#A9BBD2" stroke="#1E293B" strokeWidth="4" />
        <ellipse cx="128" cy="72" rx="19" ry="28" fill="#A9BBD2" stroke="#1E293B" strokeWidth="4" />
        <circle cx="90" cy="74" r="40" fill="#A9BBD2" stroke="#1E293B" strokeWidth="4" />
        <path d="M90 98 C90 122 88 138 78 146" stroke="#A9BBD2" strokeWidth="20" fill="none" strokeLinecap="round" />
        <path d="M90 98 C90 122 88 138 78 146" stroke="#8FA3BC" strokeWidth="6" fill="none" strokeLinecap="round" opacity="0.5" />
        <path d="M78 138 C74 148 82 152 88 148" stroke="#FFFDF7" strokeWidth="6" fill="none" strokeLinecap="round" />
        <path d="M104 138 C108 146 102 150 97 147" stroke="#FFFDF7" strokeWidth="5" fill="none" strokeLinecap="round" opacity="0.85" />

        <circle cx="74" cy="66" r="10" fill="#FFFDF7" stroke="#1E293B" strokeWidth="3" />
        <circle cx="106" cy="66" r="10" fill="#FFFDF7" stroke="#1E293B" strokeWidth="3" />
        <circle cx="76" cy="68" r="4.5" fill="#1E293B" />
        <circle cx="104" cy="68" r="4.5" fill="#1E293B" />
        {!['listen'].includes(mood) && (
          <>
            <path d="M60 52 Q74 44 88 52" stroke="#1E293B" strokeWidth="3.5" fill="none" strokeLinecap="round" />
            <path d="M92 52 Q106 44 120 52" stroke="#1E293B" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          </>
        )}
        <ellipse cx="48" cy="88" rx="9" ry="6" fill="#F5A7B8" opacity="0.7" />
        <ellipse cx="132" cy="88" rx="9" ry="6" fill="#F5A7B8" opacity="0.7" />

        <g className="appu-arm appu-arm-left" style={{ transformOrigin: '48px 118px' }}>
          <path d="M48 118 Q34 108 30 92" stroke="#8FA3BC" strokeWidth="14" fill="none" strokeLinecap="round" />
          <circle cx="29" cy="90" r="9" fill="#A9BBD2" stroke="#1E293B" strokeWidth="3.5" />
        </g>
        <g className="appu-arm appu-arm-right" style={{ transformOrigin: '132px 118px' }}>
          <path d="M132 118 Q146 108 150 92" stroke="#8FA3BC" strokeWidth="14" fill="none" strokeLinecap="round" />
          <circle cx="151" cy="90" r="9" fill="#A9BBD2" stroke="#1E293B" strokeWidth="3.5" />
        </g>

        {mood === 'listen' && (
          <g className="appu-ear-wave">
            <path d="M30 60 Q18 48 26 34" stroke="#F5A623" strokeWidth="4" fill="none" strokeLinecap="round" />
            <path d="M22 66 Q4 50 14 30" stroke="#F5A623" strokeWidth="4" fill="none" strokeLinecap="round" opacity="0.7" />
          </g>
        )}
      </svg>
    </div>
  );
}
