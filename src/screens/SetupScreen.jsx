import React, { useEffect, useRef, useState } from 'react';
import Appu from '../components/Appu.jsx';
import { verifyFolder } from '../lib/api.js';
import { playChime, speakPraise, stopAllAudio } from '../lib/audioManager.js';

export default function SetupScreen({ onStart }) {
  const [rootDir, setRootDir] = useState('session_recordings');
  const [studentId, setStudentId] = useState('student_1');
  const [abilityBand, setAbilityBand] = useState('Moderate');
  const [verifying, setVerifying] = useState(false);
  const [folderStatus, setFolderStatus] = useState(null);
  const [deviceStatus, setDeviceStatus] = useState(null);
  const [deviceError, setDeviceError] = useState(null);
  const [enabling, setEnabling] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [error, setError] = useState(null);

  const previewRef = useRef(null);
  const streamRef = useRef(null);
  const audioCtxRef = useRef(null);
  const rafRef = useRef(0);

  useEffect(() => {
    return () => {
      stopDevices();
      stopAllAudio();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function stopDevices() {
    cancelAnimationFrame(rafRef.current);
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
  }

  async function enableDevices() {
    setEnabling(true);
    setDeviceError(null);
    stopDevices();
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' },
        audio: true,
      });
      streamRef.current = s;
      if (previewRef.current) {
        previewRef.current.srcObject = s;
        previewRef.current.play().catch(() => {});
      }
      const Ctx = window.AudioContext || window.webkitAudioContext;
      const ctx = new Ctx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(s);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      source.connect(analyser);
      const buf = new Float32Array(analyser.fftSize);
      const tick = () => {
        analyser.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const rms = Math.sqrt(sum / buf.length);
        setMicLevel(Math.min(1, rms * 14));
        rafRef.current = requestAnimationFrame(tick);
      };
      tick();
      setDeviceStatus('ready');
    } catch (e) {
      setDeviceStatus('error');
      setDeviceError(e?.message || String(e));
    } finally {
      setEnabling(false);
    }
  }

  async function handleVerify() {
    setVerifying(true);
    setFolderStatus(null);
    try {
      const res = await verifyFolder(rootDir);
      setFolderStatus({ ok: true, path: res.resolvedPath });
    } catch (e) {
      setFolderStatus({ ok: false, message: e.message });
    } finally {
      setVerifying(false);
    }
  }

  async function handleStart() {
    setError(null);
    if (!studentId.trim()) {
      setError('Please enter a Student ID (e.g. student_1).');
      return;
    }
    try {
      const res = await verifyFolder(rootDir);
      stopAllAudio();
      stopDevices();
      onStart({
        rootDir: res.resolvedPath,
        rootDirInput: rootDir,
        studentId: studentId.trim(),
        abilityBand,
        startLanguage: 'ml',
        startedAt: new Date().toISOString(),
      });
    } catch (e) {
      setError(`Cannot write to the chosen folder: ${e.message}. Is the local server running?`);
    }
  }

  return (
    <div className="setup-screen">
      <div className="setup-hero">
        <Appu mood="wave" size={128} />
        <div>
          <h1 className="setup-title">
            കളിപ്പാട്ടം <span className="setup-title-en">Kalippattam</span>
          </h1>
          <p className="setup-sub">
            Malayalam behavioral &amp; learning diagnostic · Manovikas Special Schools, Kollam
          </p>
        </div>
      </div>

      <div className="setup-grid">
        <section className="setup-panel">
          <h2>Session setup</h2>

          <label className="field">
            <span>Base Save Directory</span>
            <div className="field-row">
              <input
                value={rootDir}
                onChange={(e) => {
                  setRootDir(e.target.value);
                  setFolderStatus(null);
                }}
                placeholder="e.g. D:\\Manovikas_Data or session_recordings"
                spellCheck={false}
              />
              <button className="btn btn-ghost" onClick={handleVerify} disabled={verifying}>
                {verifying ? 'Checking…' : 'Verify / Create'}
              </button>
            </div>
            {folderStatus && (
              <span className={`field-hint ${folderStatus.ok ? 'ok' : 'bad'}`}>
                {folderStatus.ok ? `✓ Writable: ${folderStatus.path}` : `✗ ${folderStatus.message}`}
              </span>
            )}
          </label>

          <label className="field">
            <span>Student ID</span>
            <input
              value={studentId}
              onChange={(e) => setStudentId(e.target.value)}
              placeholder="student_1"
              spellCheck={false}
            />
          </label>

          <div className="field-two">
            <label className="field">
              <span>Ability Band</span>
              <select value={abilityBand} onChange={(e) => setAbilityBand(e.target.value)}>
                <option>Mild</option>
                <option>Moderate</option>
                <option>Severe</option>
              </select>
            </label>
            <label className="field">
              <span>Language</span>
              <div className="field-locked">മലയാളം · Malayalam only</div>
            </label>
          </div>

          <div className="setup-note">
            Output structure: <code>{rootDir || 'session_recordings'}\\round_1\\{studentId || 'student_1'}\\…</code>
          </div>

          {error && <div className="alert bad">{error}</div>}

          <button className="btn btn-primary btn-start" onClick={handleStart}>
            Start Full-Screen Session →
          </button>
          <p className="setup-tiny">
            The student canvas is uncluttered and errorless. Press <b>Tab</b> anytime to toggle the
            facilitator bar.
          </p>
        </section>

        <section className="setup-panel">
          <h2>Device check</h2>
          <div className="device-preview-wrap">
            <video ref={previewRef} autoPlay playsInline muted className="device-preview" />
            {deviceStatus !== 'ready' && (
              <div className="device-placeholder">
                {enabling ? 'Requesting camera & microphone…' : 'Camera preview' }
              </div>
            )}
            <div className="device-mic">
              <span>MIC</span>
              <div className="device-mic-bar">
                <div className="device-mic-fill" style={{ width: `${micLevel * 100}%` }} />
              </div>
            </div>
          </div>

          <div className="device-actions">
            <button className="btn btn-ghost" onClick={enableDevices} disabled={enabling}>
              {deviceStatus === 'ready' ? 'Re-check devices' : 'Enable camera & mic'}
            </button>
            <button
              className="btn btn-ghost"
              onClick={() => {
                playChime('correct');
              }}
            >
              Test speaker 🔊
            </button>
            <button
              className="btn btn-ghost"
              onClick={() => {
                speakPraise('അപ്പു തയ്യാറാണ്!');
              }}
            >
              Test Malayalam voice
            </button>
          </div>

          {deviceError && <div className="alert bad">{deviceError}</div>}
          {deviceStatus === 'ready' && (
            <div className="alert good">✓ Camera and microphone are ready.</div>
          )}

          <ul className="setup-checklist">
            <li>Place the laptop so the screen is at the child's eye level.</li>
            <li>Keep the child ~50–70 cm from the webcam for gaze tracking.</li>
            <li>Use headphones on the child if the room is noisy.</li>
            <li>Do not touch the mouse — use the facilitator hotkeys.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}
