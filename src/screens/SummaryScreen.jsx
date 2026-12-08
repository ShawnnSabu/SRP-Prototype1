import React, { useState } from 'react';
import Appu from '../components/Appu.jsx';
import { openFolder } from '../lib/api.js';
import { formatPct, formatMs } from '../lib/stats.js';

function Stat({ label, value, sub }) {
  return (
    <div className="stat">
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
      {sub && <div className="stat-sub">{sub}</div>}
    </div>
  );
}

function Recommendation({ icon, title, value, tone = 'blue' }) {
  return (
    <div className={`recommendation tone-${tone}`}>
      <div className="rec-icon">{icon}</div>
      <div>
        <div className="rec-title">{title}</div>
        <div className="rec-value">{value || 'Not enough data'}</div>
      </div>
    </div>
  );
}

export default function SummaryScreen({ config, results, saved, onExit }) {
  const [opening, setOpening] = useState(false);

  const r1 = results[1]?.summary;
  const r2 = results[2]?.summary;
  const r3 = results[3]?.summary;

  const roundComplete = (n) => !!results[n]?.telemetry;

  const recommendations = [
    {
      icon: '🧩',
      title: 'Recommended Screen Layout',
      value: r1?.recommended_layout,
      tone: 'blue',
    },
    {
      icon: '⏳',
      title: 'Optimal Time-Delay Setting',
      value: r2?.recommended_delay,
      tone: 'amber',
    },
    {
      icon: '🗣️',
      title: 'Speech Module Readiness',
      value: r3?.speech_readiness,
      tone: 'green',
    },
    {
      icon: '🎯',
      title: 'Attention Span Limit',
      value: r3 ? `Focused for ${r3.attention_limit}` : null,
      tone: 'violet',
    },
    {
      icon: '🎁',
      title: 'Best Reward Style',
      value: r2?.best_reward,
      tone: 'rose',
    },
  ];

  async function handleOpen(path) {
    setOpening(true);
    try {
      await openFolder(path || config.rootDir);
    } catch {
      /* ignore */
    } finally {
      setOpening(false);
    }
  }

  return (
    <div className="summary-screen">
      <header className="summary-hero">
        <Appu mood="celebrate" size={110} />
        <div>
          <h1 className="summary-title">അഭിനന്ദനങ്ങൾ! · Session Summary</h1>
          <p className="summary-sub">
            {config.studentId} · {config.abilityBand} band · Malayalam only
          </p>
        </div>
        <div className="summary-actions">
          <button className="btn btn-ghost" onClick={() => handleOpen(config.rootDir)} disabled={opening}>
            📁 Open recordings
          </button>
          <button className="btn btn-primary" onClick={onExit}>
            New session
          </button>
        </div>
      </header>

      <section className="summary-section">
        <h2>Diagnostic recommendations</h2>
        <div className="recommendation-grid">
          {recommendations.map((rec) => (
            <Recommendation key={rec.title} {...rec} />
          ))}
        </div>
      </section>

      <section className="summary-section">
        <h2>Round 1 · നോക്കൂ, കാണിക്കൂ</h2>
        {r1 ? (
          <div className="stat-grid">
            <Stat label="First-attempt accuracy" value={formatPct(r1.accuracy)} sub={`${r1.trials} trials`} />
            <Stat label="Avg selection latency" value={formatMs(r1.avg_selection_latency_ms)} />
            <Stat label="Avg first gaze → target" value={formatMs(r1.avg_first_gaze_to_target_ms)} />
            <Stat label="Gaze switches" value={r1.gaze_switches_total} sub="hesitation" />
            <Stat label="2-choice accuracy" value={formatPct(r1.accuracy_2choice)} />
            <Stat label="4-choice accuracy" value={formatPct(r1.accuracy_4choice)} />
          </div>
        ) : (
          <p className="summary-empty">Round 1 not completed.</p>
        )}
      </section>

      <section className="summary-section">
        <h2>Round 2 · കാത്തിരിക്കാം, കണ്ടെത്താം</h2>
        {r2 ? (
          <div className="stat-grid">
            <Stat label="Independent during delay" value={formatPct(r2.answered_before_cue_rate)} />
            <Stat label="3 s independent rate" value={formatPct(r2.independent_rate_3s)} />
            <Stat label="5 s independent rate" value={formatPct(r2.independent_rate_5s)} />
            <Stat label="Gaze shift on cue" value={formatMs(r2.avg_gaze_shift_on_cue_ms)} />
            <Stat label="Peak smile" value={r2.peak_smile?.toFixed?.(2) ?? r2.peak_smile} />
            <Stat label="Best reward" value={r2.best_reward} />
          </div>
        ) : (
          <p className="summary-empty">Round 2 not completed.</p>
        )}
      </section>

      <section className="summary-section">
        <h2>Round 3 · പറയൂ, കളിക്കൂ</h2>
        {r3 ? (
          <div className="stat-grid">
            <Stat label="Vocal attempt rate" value={formatPct(r3.vocal_attempt_rate)} sub={`${r3.trials} trials`} />
            <Stat label="Avg voice onset" value={formatMs(r3.avg_voice_onset_latency_ms)} />
            <Stat label="Jaw-open confirmed" value={formatPct(r3.jaw_open_confirmed_rate)} />
            <Stat label="Peak smile" value={r3.peak_smile?.toFixed?.(2) ?? r3.peak_smile} />
            <Stat label="Attention limit" value={r3.attention_limit} />
            <Stat label="Speech readiness" value={r3.speech_readiness} />
          </div>
        ) : (
          <p className="summary-empty">Round 3 not completed.</p>
        )}
      </section>

      <section className="summary-section">
        <h2>Saved files</h2>
        <div className="saved-list">
          {[1, 2, 3].map((n) => {
            const s = saved[n];
            const err = results[`${n}_error`];
            return (
              <div key={n} className={`saved-card ${s ? 'ok' : 'missing'}`}>
                <div className="saved-head">
                  <span className="saved-round">Round {n}</span>
                  <span className={`saved-badge ${s ? 'ok' : 'bad'}`}>
                    {s ? '✓ Saved locally' : err ? '✗ Save failed' : '— Not completed'}
                  </span>
                </div>
                {s?.dir && <div className="saved-dir">{s.dir}</div>}
                <ul className="saved-files">
                  {s?.files?.video && <li>🎥 {s.files.video}</li>}
                  {s?.files?.audio && <li>🎤 {s.files.audio}</li>}
                  {s?.files?.telemetry && <li>📄 {s.files.telemetry}</li>}
                  {s?.files?.summaryCsv && <li>📊 {s.files.summaryCsv}</li>}
                </ul>
                {err && <div className="saved-err">{err}</div>}
              </div>
            );
          })}
        </div>
        <p className="saved-hint">
          A single aggregated row per round is appended to <code>master_summary.csv</code> in the base folder.
        </p>
      </section>
    </div>
  );
}
