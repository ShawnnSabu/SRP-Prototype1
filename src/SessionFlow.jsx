import React, { useEffect, useState } from 'react';
import { useSession } from './state/SessionContext.jsx';
import FacilitatorBar from './components/FacilitatorBar.jsx';
import Appu from './components/Appu.jsx';
import Round1 from './screens/Round1.jsx';
import Round2 from './screens/Round2.jsx';
import Round3 from './screens/Round3.jsx';
import SummaryScreen from './screens/SummaryScreen.jsx';

export default function SessionFlow({ config, onExit }) {
  const { stream, vision, mediaError, reacquire } = useSession();
  const [phase, setPhase] = useState('prepare');
  const [showBar, setShowBar] = useState(true);
  const [results, setResults] = useState({});
  const [saved, setSaved] = useState({});
  const [hud, setHud] = useState({ targetLabel: '', promptTag: 'none' });
  const [waitLong, setWaitLong] = useState(false);

  useEffect(() => {
    if (stream && vision.status !== 'loading') {
      setPhase((p) => (p === 'prepare' ? 'round1' : p));
    }
  }, [stream, vision.status]);

  useEffect(() => {
    const t = setTimeout(() => setWaitLong(true), 12000);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Tab') {
        e.preventDefault();
        setShowBar((s) => !s);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const completeRound = (round, payload) => {
    setResults((r) => ({ ...r, [round]: { telemetry: payload.telemetry, summary: payload.summary } }));
    if (payload.saved) setSaved((s) => ({ ...s, [round]: payload.saved }));
    if (payload.savedError) {
      setResults((r) => ({ ...r, [`${round}_error`]: payload.savedError }));
    }
    if (payload.endedEarly) {
      setPhase('summary');
      return;
    }
    setPhase(round === 1 ? 'round2' : round === 2 ? 'round3' : 'summary');
  };

  if (!stream && mediaError) {
    return (
      <div className="prepare-screen">
        <div className="prepare-card">
          <Appu mood="idle" size={110} />
          <h2>Camera &amp; microphone are required</h2>
          <p className="prepare-sub">{mediaError}</p>
          <div className="prepare-actions">
            <button className="btn btn-primary" onClick={reacquire}>
              Retry
            </button>
            <button className="btn btn-ghost" onClick={onExit}>
              Back to setup
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'prepare') {
    return (
      <div className="prepare-screen">
        <div className="prepare-card">
          <Appu mood="wave" size={120} />
          <h2>Preparing session…</h2>
          <div className="prepare-checks">
            <div className={`prepare-check ${stream ? 'ok' : 'wait'}`}>
              {stream ? '✓' : '…'} Camera &amp; microphone
            </div>
            <div
              className={`prepare-check ${
                vision.status === 'running' ? 'ok' : vision.status === 'error' ? 'bad' : 'wait'
              }`}
            >
              {vision.status === 'running'
                ? '✓ Gaze & affect engine ready'
                : vision.status === 'error'
                ? '! Gaze engine unavailable (continuing)'
                : '… Loading MediaPipe FaceLandmarker'}
            </div>
            <div className="prepare-check ok">✓ Local storage: {config.rootDir}</div>
          </div>
          {mediaError && <div className="alert">{mediaError}</div>}
          {waitLong && stream && (
            <button className="btn btn-primary" onClick={() => setPhase('round1')}>
              Continue now →
            </button>
          )}
          <p className="prepare-sub">
            Ask the child to sit comfortably and look at the screen. Do not touch the mouse.
          </p>
        </div>
      </div>
    );
  }

  const roundNum = phase === 'round1' ? 1 : phase === 'round2' ? 2 : phase === 'round3' ? 3 : null;

  return (
    <div className="app-shell">
      {phase === 'round1' && (
        <Round1 showBar={showBar} onHud={setHud} onComplete={(p) => completeRound(1, p)} />
      )}
      {phase === 'round2' && (
        <Round2 showBar={showBar} onHud={setHud} onComplete={(p) => completeRound(2, p)} />
      )}
      {phase === 'round3' && (
        <Round3 showBar={showBar} onHud={setHud} onComplete={(p) => completeRound(3, p)} />
      )}
      {phase === 'summary' && (
        <SummaryScreen config={config} results={results} saved={saved} onExit={onExit} />
      )}

      {roundNum && (
        <FacilitatorBar
          show={showBar}
          onToggle={() => setShowBar((s) => !s)}
          round={roundNum}
          phase={phase}
          targetLabel={hud.targetLabel}
          promptTag={hud.promptTag}
        />
      )}
    </div>
  );
}
