import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSession } from '../state/SessionContext.jsx';
import { useRoundRecording } from '../hooks/useRoundRecording.js';
import { useHotkeys } from '../hooks/useHotkeys.js';
import { buildRound3Trials } from '../data/trials.js';
import { ITEMS } from '../data/items.js';
import { playWord, playChime, stopAllAudio } from '../lib/audioManager.js';
import { summarizeRound3 } from '../lib/summary.js';
import ObjectCard from '../components/ObjectCard.jsx';
import Appu from '../components/Appu.jsx';
import SavingOverlay from '../components/SavingOverlay.jsx';

const LISTEN_MS = 5000;

export default function Round3({ onComplete, showBar, onHud }) {
  const { config, vision, meter } = useSession();
  const { finish } = useRoundRecording(3);
  const trials = useMemo(() => buildRound3Trials(ITEMS), []);

  const [trialIdx, setTrialIdx] = useState(0);
  const [phase, setPhase] = useState('prompting');
  const [saving, setSaving] = useState(false);
  const [savedError, setSavedError] = useState(null);
  const [listenRemaining, setListenRemaining] = useState(5);
  const [micDb, setMicDb] = useState(-90);

  const trial = trials[trialIdx];
  const meterLevel = Math.max(0, Math.min(1, (micDb + 60) / 50));

  useEffect(() => {
    const id = setInterval(() => {
      setMicDb(meter.ref.current?.db ?? -90);
    }, 100);
    return () => clearInterval(id);
  }, [meter]);

  const mountedRef = useRef(true);
  const phaseRef = useRef('prompting');
  const idxRef = useRef(0);
  const trialRef = useRef(null);
  const roundStartRef = useRef(0);
  const listeningStartRef = useRef(0);
  const onsetRef = useRef(null);
  const vocalDurRef = useRef(0);
  const peakDbRef = useRef(-100);
  const peakWhileSpeakingRef = useRef(-100);
  const jawConfirmedRef = useRef(false);
  const wasSpeakingRef = useRef(false);
  const lastTickRef = useRef(0);
  const finalizedRef = useRef(false);
  const telemetryRef = useRef([]);
  const curveRef = useRef([]);
  const listeningTimer = useRef(0);
  const listenTick = useRef(0);
  const tokenRef = useRef(0);
  const finishedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    roundStartRef.current = performance.now();
    return () => {
      mountedRef.current = false;
      clearTimeout(listeningTimer.current);
      clearInterval(listenTick.current);
      stopAllAudio();
    };
  }, []);

  // Attention-decay curve sampled every 200 ms across the whole round.
  useEffect(() => {
    const id = setInterval(() => {
      const m = vision.metricsRef.current;
      curveRef.current.push({
        timestamp_ms: Math.round(performance.now() - roundStartRef.current),
        gaze_on_screen: !!(m.faceDetected && m.direction !== 'off-screen'),
        head_yaw_deg: Math.round((m.headYaw || 0) * 10) / 10,
        brow_furrow: Math.round((m.browFurrow || 0) * 1000) / 1000,
        smile: Math.round((m.smile || 0) * 1000) / 1000,
      });
    }, 200);
    return () => clearInterval(id);
  }, [vision]);

  // Begin each trial: speak the word, then open a 5-second listening window.
  useEffect(() => {
    const t = trials[trialIdx];
    if (!t) return;
    trialRef.current = t;
    idxRef.current = trialIdx;
    finalizedRef.current = false;
    onsetRef.current = null;
    vocalDurRef.current = 0;
    peakDbRef.current = -100;
    peakWhileSpeakingRef.current = -100;
    jawConfirmedRef.current = false;
    wasSpeakingRef.current = false;
    lastTickRef.current = 0;
    setPhase('prompting');
    phaseRef.current = 'prompting';
    setListenRemaining(5);
    onHud({ targetLabel: `${t.item.ml} / ${t.item.en}`, promptTag: 'none' });

    const token = ++tokenRef.current;
    clearTimeout(listeningTimer.current);
    clearInterval(listenTick.current);

    (async () => {
      try {
        await playWord(t.item);
      } catch {
        /* ignore */
      }
      if (tokenRef.current !== token || !mountedRef.current) return;
      listeningStartRef.current = performance.now();
      phaseRef.current = 'listening';
      setPhase('listening');
      const start = performance.now();
      listenTick.current = setInterval(() => {
        setListenRemaining(Math.max(0, (LISTEN_MS - (performance.now() - start)) / 1000));
      }, 100);
      listeningTimer.current = setTimeout(() => {
        if (mountedRef.current && phaseRef.current === 'listening') {
          phaseRef.current = 'rating';
          setPhase('rating');
          clearInterval(listenTick.current);
        }
      }, LISTEN_MS);
    })();

    return () => {
      clearTimeout(listeningTimer.current);
      clearInterval(listenTick.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trialIdx]);

  // Voice-onset / vocalization detector.
  useEffect(() => {
    const id = setInterval(() => {
      if (phaseRef.current !== 'listening') return;
      const a = meter.ref.current;
      const m = vision.metricsRef.current;
      const now = performance.now();
      const speaking = !!(a && a.speaking);
      const dt = lastTickRef.current ? now - lastTickRef.current : 0;
      lastTickRef.current = now;

      if (speaking) {
        if (onsetRef.current == null) onsetRef.current = now - listeningStartRef.current;
        if (wasSpeakingRef.current) vocalDurRef.current += dt;
        if (a.db > peakWhileSpeakingRef.current) peakWhileSpeakingRef.current = a.db;
        if (m.jawOpen > 0.25) jawConfirmedRef.current = true;
      }
      if (a && a.db > peakDbRef.current) peakDbRef.current = a.db;
      wasSpeakingRef.current = speaking;
    }, 50);
    return () => clearInterval(id);
  }, [trialIdx, meter, vision]);

  function finalizeTrial(rating) {
    if (finalizedRef.current) return;
    finalizedRef.current = true;
    const t = trialRef.current;
    if (!t) return;
    const onset = onsetRef.current;
    const attempted = rating === 'clear_attempt' || rating === 'approximate_sound' || onset != null;
    const peak = peakWhileSpeakingRef.current > -100 ? peakWhileSpeakingRef.current : peakDbRef.current;
    telemetryRef.current.push({
      trial_id: t.trial_id,
      word_ml: t.item.ml,
      word_en: t.item.en,
      syllable_count: t.item.syllables,
      language: t.language,
      voice_onset_latency_ms: onset == null ? null : Math.round(onset),
      vocal_duration_ms: Math.round(vocalDurRef.current),
      peak_rms_db: Math.round(peak * 10) / 10,
      jaw_open_confirmed: !!jawConfirmedRef.current,
      facilitator_vocal_rating: rating,
      attempted,
    });
  }

  async function finishRound(endedEarly) {
    if (finishedRef.current) return;
    finishedRef.current = true;
    tokenRef.current += 1;
    phaseRef.current = 'done';
    setPhase('done');
    stopAllAudio();
    clearTimeout(listeningTimer.current);
    clearInterval(listenTick.current);
    setSaving(true);
    const telemetry = {
      round: 3,
      startedAt: roundStartRef.current,
      endedAt: performance.now(),
      durationMs: Math.round(performance.now() - roundStartRef.current),
      startLanguage: config.startLanguage,
      endedEarly: !!endedEarly,
      trials: telemetryRef.current.slice(),
      attention_decay_curve: curveRef.current.slice(),
    };
    const summary = summarizeRound3(telemetry);
    try {
      const res = await finish(telemetry, summary);
      onComplete({ telemetry, summary, saved: res, endedEarly });
    } catch (e) {
      onComplete({ telemetry, summary, saved: null, savedError: e.message, endedEarly });
    }
  }

  function advance() {
    clearTimeout(listeningTimer.current);
    clearInterval(listenTick.current);
    stopAllAudio();
    tokenRef.current += 1;
    phaseRef.current = 'transition';
    const next = idxRef.current + 1;
    if (next >= trials.length) finishRound(false);
    else setTrialIdx(next);
  }

  function rate(rating) {
    const ph = phaseRef.current;
    if (ph !== 'listening' && ph !== 'rating') return;
    finalizeTrial(rating);
    playChime('soft');
    advance();
  }

  useHotkeys({
    y: () => rate('clear_attempt'),
    n: () => rate('no_response'),
    a: () => rate('approximate_sound'),
    g: () => rate('gesture_only'),
    c: () => rate('clear_attempt'),
    r: () => {
      const t = trialRef.current;
      if (t && (phaseRef.current === 'listening' || phaseRef.current === 'rating')) {
        playWord(t.item).catch(() => {});
      }
    },
    ' ': () => {
      if (phaseRef.current === 'listening' || phaseRef.current === 'rating') rate('no_response');
    },
    f: () => finishRound(true),
  });

  const cardOption = trial
    ? { item: trial.item, position: 'center', key: 1, isTarget: true }
    : null;

  return (
    <div className="round-screen round-3">
      <div className="round-header">
        <Appu mood={phase === 'prompting' ? 'idle' : 'listen'} size={142} />
      </div>

      <div className="round-meta">
        Trial {trial ? trial.trial_id : 0}/{trials.length} · {trial?.item.syllables || 0} syllables ·{' '}
        Malayalam
      </div>

      <div className="card-stage card-stage-single" key={trialIdx}>
        {cardOption && (
          <ObjectCard
            option={cardOption}
            variant="photo"
            showKey={false}
            className="round3-card"
          />
        )}
      </div>

      <div className="voice-meter">
        <div className={`voice-say ${phase === 'listening' ? 'is-live' : ''}`}>
          {phase === 'prompting' ? 'ശ്രദ്ധിക്കൂ…' : phase === 'listening' ? 'പറയൂ!' : 'നന്നായി!'}
        </div>
        <div className="voice-stars">
          {[0, 1, 2, 3, 4].map((i) => {
            const boost = meterLevel * (0.6 + i * 0.12);
            return (
              <span
                key={i}
                className="voice-star"
                style={{ transform: `scale(${0.55 + boost * 1.1})`, opacity: 0.35 + meterLevel * 0.65 }}
              >
                ⭐
              </span>
            );
          })}
        </div>
        {showBar && phase === 'listening' && (
          <div className="listen-countdown">listening… {listenRemaining.toFixed(1)}s</div>
        )}
      </div>

      {phase === 'rating' && (
        <div className="rating-hint">
          Facilitator: <b>Y</b> clear · <b>A</b> approx · <b>G</b> gesture · <b>N</b> none · <b>F</b> fatigue
        </div>
      )}

      <div className="trial-dots">
        {trials.map((t, i) => (
          <span
            key={t.trial_id}
            className={`trial-dot ${i < trialIdx ? 'done' : ''} ${i === trialIdx ? 'current' : ''} ${
              telemetryRef.current[i]?.attempted ? 'correct' : ''
            }`}
          />
        ))}
      </div>

      <SavingOverlay show={saving} message="Saving Round 3…" />
      {savedError && <div className="alert bad floating">{savedError}</div>}
    </div>
  );
}
