import React from 'react';

export default function SavingOverlay({ show, message = 'Saving round files…' }) {
  if (!show) return null;
  return (
    <div className="saving-overlay">
      <div className="saving-card">
        <div className="spinner" />
        <div className="saving-text">{message}</div>
        <div className="saving-sub">Writing video, audio and telemetry to the local folder.</div>
      </div>
    </div>
  );
}
