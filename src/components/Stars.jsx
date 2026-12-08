import React from 'react';

const STAR_COUNT = 14;

export default function Stars({ show, big = false }) {
  if (!show) return null;
  return (
    <div className={`stars-overlay ${big ? 'stars-big' : ''}`} aria-hidden="true">
      {Array.from({ length: STAR_COUNT }).map((_, i) => {
        const left = (i * 100) / STAR_COUNT + (i % 3) * 2;
        const delay = (i % 5) * 0.07;
        const size = 22 + (i % 4) * 10;
        return (
          <span
            key={i}
            className="star"
            style={{ left: `${left}%`, animationDelay: `${delay}s`, fontSize: `${size}px` }}
          >
            ⭐
          </span>
        );
      })}
    </div>
  );
}
