import React, { useEffect, useRef, useState } from 'react';
import { useSession } from '../state/SessionContext.jsx';

function fmtClock(ms) {
  const total = Math.floor(ms / 1000);
  const m = String(Math.floor(total / 60)).padStart(2, '0');
  const s = String(total % 60).padStart(2, '0');
  return `${m}:${s}`;
}

export default function FacilitatorBar({ show, onToggle, round, phase, targetLabel, promptTag }) {
  const { stream, vision, meter, config, mediaError } = useSession();
  const videoRef = useRef(null);
  const [elapsed, setElapsed] = useState(0);
  const startRef = useRef(Date.now());

  useEffect(() => {
    startRef.current = Date.now();
    setElapsed(0);
  }, [round, phase]);

  useEffect(() => {
    const id = setInterval(() => setElapsed(Date.now() - startRef.current), 500);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const v = videoRef.current;
    if (v && stream) {
      v.srcObject = stream;
      v.play().catch(() => {});
    }
  }, [stream, show]);

  // Poll live signals locally so the full app does not re-render at 10 Hz.
  const [live, setLive] = useState({
    gazeX: 0.5,
    gazeY: 0.5,
    direction: 'off-screen',
    faceDetected: false,
    db: -90,
  });
  useEffect(() => {
    const id = setInterval(() => {
      const m = vision.metricsRef.current;
      const a = meter.ref.current;
      setLive({
        gazeX: m.gazeX,
        gazeY: m.gazeY,
        direction: m.direction,
        faceDetected: m.faceDetected,
        db: a?.db ?? -90,
      });
    }, 120);
    return () => clearInterval(id);
  }, [vision, meter]);

  const ui = live;
  const db = live.db;
  const micPct = Math.max(0, Math.min(100, ((db + 70) / 65) * 100));
  const micColor = db > -20 ? '#4ade80' : db > -40 ? '#facc15' : '#64748b';
  const gazeOn = ui.faceDetected;

  return (
    <>
      <div className={`facilitator-bar ${show ? 'is-open' : 'is-closed'}`} aria-hidden={!show}>
        <div className="fb-inner">
        <div className="fb-preview">
          <video ref={videoRef} autoPlay playsInline muted className="fb-video" />
          <div
            className={`fb-gaze-dot ${gazeOn ? 'on' : 'off'}`}
            style={{ left: `${Math.min(96, Math.max(4, ui.gazeX * 100))}%`, top: `${Math.min(90, Math.max(8, ui.gazeY * 100))}%` }}
            title={`${ui.direction}${gazeOn ? '' : ' · no face'}`}
          />
          <span className="fb-rec">
            <span className="fb-rec-dot" /> REC {fmtClock(elapsed)}
          </span>
        </div>

        <div className="fb-mid">
          <div className="fb-mic-row">
            <span className="fb-label">MIC</span>
            <div className="fb-mic-bar">
              <div className="fb-mic-fill" style={{ width: `${micPct}%`, background: micColor }} />
            </div>
            <span className="fb-mono">{db.toFixed(0)} dB</span>
          </div>
          <div className="fb-info-row">
            <span className={`fb-chip ${vision.status === 'running' ? 'ok' : 'warn'}`}>
              {vision.status === 'running' ? `GAZE ${ui.direction}` : vision.status}
            </span>
            <span className="fb-chip">R{round}</span>
            {targetLabel && <span className="fb-target">🎯 {targetLabel}</span>}
            {promptTag && promptTag !== 'none' && <span className="fb-chip tag">{promptTag}</span>}
            {mediaError && <span className="fb-chip warn" title={mediaError}>media warning</span>}
          </div>
        </div>

        <div className="fb-right">
          <div className="fb-savepath" title={config.rootDir}>
            {config.rootDir}\round_{round}\{config.studentId}
          </div>
          <div className="fb-keys">
            <b>1-4</b> select · <b>Y/N</b> voice · <b>H/V/G</b> prompt · <b>R</b> replay ·{' '}
            <b>Space</b> next · <b>F</b> fatigue
          </div>
        </div>

          <button className="fb-toggle" onClick={onToggle} title="Toggle facilitator bar (Tab)">
            {show ? 'HIDE ▾' : '▲'}
          </button>
        </div>
      </div>
      {!show && (
        <button className="fb-reopen" onClick={onToggle} title="Show facilitator bar (Tab)">
          ▲ Facilitator (Tab)
        </button>
      )}
    </>
  );
}
