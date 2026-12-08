import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSession } from '../state/SessionContext.jsx';
import { useRoundRecording } from '../hooks/useRoundRecording.js';
import { useHotkeys } from '../hooks/useHotkeys.js';
import { buildRound1Trials } from '../data/trials.js';
import { ITEMS } from '../data/items.js';
import { hitTest } from '../lib/gaze.js';
import { playPrompt, playChime, speakPraise, stopAllAudio } from '../lib/audioManager.js';
import { summarizeRound1 } from '../lib/summary.js';
import ObjectCard from '../components/ObjectCard.jsx';
import Appu from '../components/Appu.jsx';
import Stars from '../components/Stars.jsx';
import SavingOverlay from '../components/SavingOverlay.jsx';

export default function Round1({ onComplete, showBar, onHud }) {
  const { config, vision } = useSession();
  const { finish } = useRoundRecording(1);
  const trials = useMemo(() => buildRound1Trials(ITEMS), []);

  const [trialIdx, setTrialIdx] = useState(0);
  const [phase, setPhase] = useState('awaiting');
  const [selectedKey, setSelectedKey] = useState(null);
  const [wrongKeys, setWrongKeys] = useState([]);
  const [mascot, setMascot] = useState('idle');
  const [showStars, setShowStars] = useState(false);
  const [saving, setSaving] = useState(false);
  const [savedError, setSavedError] = useState(null);

  const trial = trials[trialIdx];
  const options = trial ? trial.options : [];

  const mountedRef = useRef(true);
  const phaseRef = useRef('awaiting');
  const idxRef = useRef(0);
  const trialRef = useRef(null);
  const trialStartRef = useRef(0);
  const roundStartRef = useRef(0);
  const cardRefs = useRef([]);
  const rectsRef = useRef([]);
  const accRef = useRef(null);
  const attemptsRef = useRef([]);
  const promptTagRef = useRef('none');
  const finalizedRef = useRef(false);
  const telemetryRef = useRef([]);
  const wrongKeysRef = useRef([]);
  const advanceTimer = useRef(0);
  const repromptTimer = useRef(0);
  const finishedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    roundStartRef.current = performance.now();
    return () => {
      mountedRef.current = false;
      clearTimeout(advanceTimer.current);
      clearTimeout(repromptTimer.current);
      stopAllAudio();
    };
  }, []);

  function playCurrentPrompt() {
    const t = trialRef.current;
    if (!t) return;
    stopAllAudio();
    playPrompt(t.target).catch(() => {});
  }

  function measureCards() {
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    rectsRef.current = cardRefs.current.slice(0, options.length).map((el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left / w, y: r.top / h, w: r.width / w, h: r.height / h };
    });
  }

  // Set up each trial.
  useEffect(() => {
    if (!trial) return;
    trialRef.current = trial;
    idxRef.current = trialIdx;
    finalizedRef.current = false;
    clearTimeout(repromptTimer.current);
    phaseRef.current = 'awaiting';
    setPhase('awaiting');
    setSelectedKey(null);
    setWrongKeys([]);
    wrongKeysRef.current = [];
    setMascot(trialIdx === 0 ? 'wave' : 'idle');
    setShowStars(false);
    attemptsRef.current = [];
    promptTagRef.current = 'none';
    cardRefs.current.length = trial.options.length;
    trialStartRef.current = performance.now();
    accRef.current = {
      firstGaze: null,
      dwellTarget: 0,
      dwellDistractor: 0,
      switches: 0,
      lastRegion: null,
      lastSample: performance.now(),
    };
    onHud({ targetLabel: `${trial.target.ml} / ${trial.target.en}`, promptTag: 'none' });

    const raf = requestAnimationFrame(measureCards);
    const t = setTimeout(measureCards, 80);
    playCurrentPrompt();
    const idle = setTimeout(() => {
      if (mountedRef.current && phaseRef.current === 'awaiting') setMascot('idle');
    }, 1600);

    const onResize = () => measureCards();
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t);
      clearTimeout(idle);
      window.removeEventListener('resize', onResize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trialIdx]);

  // Sample gaze while awaiting a selection.
  useEffect(() => {
    if (phase !== 'awaiting') return;
    const id = setInterval(() => {
      const m = vision.metricsRef.current;
      const t = trialRef.current;
      const acc = accRef.current;
      if (!t || !acc || !m.faceDetected) return;
      const now = performance.now();
      const dt = now - acc.lastSample;
      acc.lastSample = now;
      const idx = hitTest(rectsRef.current, m.gazeX, m.gazeY);
      if (idx >= 0 && t.options[idx]) {
        const opt = t.options[idx];
        if (opt.isTarget) {
          if (acc.firstGaze == null) acc.firstGaze = now - trialStartRef.current;
          acc.dwellTarget += dt;
        } else {
          acc.dwellDistractor += dt;
        }
        if (acc.lastRegion !== null && acc.lastRegion !== idx) acc.switches += 1;
        acc.lastRegion = idx;
      } else {
        acc.lastRegion = null;
      }
    }, 100);
    return () => clearInterval(id);
  }, [phase, trialIdx, vision]);

  function buildTrialRecord() {
    const t = trialRef.current;
    const acc = accRef.current;
    if (!t || !acc) return null;
    const attempts = attemptsRef.current;
    const firstAttemptCorrect = attempts.length > 0 ? !!attempts[0].correct : false;
    const correctAttempt = attempts.find((a) => a.correct) || null;
    const lastAttempt = attempts.length ? attempts[attempts.length - 1] : null;
    return {
      trial_id: t.trial_id,
      num_choices: t.num_choices,
      target_item_ml: t.target.ml,
      target_item_en: t.target.en,
      target_position: t.target_position,
      language_order: t.language_order,
      first_gaze_to_target_ms: acc.firstGaze == null ? null : Math.round(acc.firstGaze),
      gaze_dwell_target_ms: Math.round(acc.dwellTarget),
      gaze_dwell_distractor_ms: Math.round(acc.dwellDistractor),
      gaze_switches_count: acc.switches,
      facilitator_selection_key: correctAttempt ? correctAttempt.key : lastAttempt ? lastAttempt.key : null,
      selection_latency_ms: correctAttempt
        ? Math.round(correctAttempt.latency_ms)
        : firstAttemptCorrect
        ? Math.round(attempts[0].latency_ms)
        : lastAttempt
        ? Math.round(lastAttempt.latency_ms)
        : null,
      first_attempt_correct: firstAttemptCorrect,
      solved: !!correctAttempt,
      is_correct: firstAttemptCorrect,
      prompt_tag: promptTagRef.current,
      attempts: attempts.slice(),
      duration_ms: Math.round(performance.now() - trialStartRef.current),
    };
  }

  function finalizeTrial() {
    if (finalizedRef.current) return;
    finalizedRef.current = true;
    const rec = buildTrialRecord();
    if (rec) telemetryRef.current.push(rec);
  }

  async function finishRound(endedEarly) {
    if (finishedRef.current) return;
    finishedRef.current = true;
    phaseRef.current = 'done';
    setPhase('done');
    stopAllAudio();
    clearTimeout(advanceTimer.current);
    setSaving(true);
    const telemetry = {
      round: 1,
      startedAt: roundStartRef.current,
      endedAt: performance.now(),
      durationMs: Math.round(performance.now() - roundStartRef.current),
      startLanguage: config.startLanguage,
      endedEarly: !!endedEarly,
      trials: telemetryRef.current.slice(),
    };
    const summary = summarizeRound1(telemetry);
    try {
      const res = await finish(telemetry, summary);
      onComplete({ telemetry, summary, saved: res, endedEarly });
    } catch (e) {
      onComplete({ telemetry, summary, saved: null, savedError: e.message, endedEarly });
    }
  }

  function advance() {
    clearTimeout(advanceTimer.current);
    clearTimeout(repromptTimer.current);
    stopAllAudio();
    phaseRef.current = 'transition';
    const next = idxRef.current + 1;
    if (next >= trials.length) {
      finishRound(false);
    } else {
      setTrialIdx(next);
    }
  }

  function handleSelection(key) {
    if (phaseRef.current !== 'awaiting') return;
    const t = trialRef.current;
    if (!t) return;
    const opt = t.options.find((o) => o.key === key);
    if (!opt) return;
    const now = performance.now();
    const latency = now - trialStartRef.current;
    const correct = !!opt.isTarget;
    attemptsRef.current.push({
      key,
      correct,
      latency_ms: Math.round(latency),
      ts_ms: Math.round(latency),
    });

    if (correct) {
      setSelectedKey(key);
      phaseRef.current = 'feedback';
      setPhase('feedback');
      setMascot(Math.random() < 0.5 ? 'celebrate' : 'clap');
      setShowStars(true);
      stopAllAudio();
      playChime('correct');
      speakPraise('മിടുക്കൻ! ശരിയാണ്!');
      finalizeTrial();
      advanceTimer.current = setTimeout(() => {
        if (mountedRef.current) advance();
      }, 1900);
    } else {
      wrongKeysRef.current = [...wrongKeysRef.current, key];
      setWrongKeys(wrongKeysRef.current);
      setMascot('idle');
      playChime('soft');
      clearTimeout(repromptTimer.current);
      repromptTimer.current = setTimeout(() => {
        if (mountedRef.current && phaseRef.current === 'awaiting') playCurrentPrompt();
      }, 650);
    }
  }

  function tagPrompt(tag) {
    promptTagRef.current = tag;
    onHud({ targetLabel: trial ? `${trial.target.ml} / ${trial.target.en}` : '', promptTag: tag });
  }

  useHotkeys({
    '1': () => handleSelection(1),
    '2': () => handleSelection(2),
    '3': () => handleSelection(3),
    '4': () => handleSelection(4),
    h: () => tagPrompt('hand_over_hand'),
    v: () => tagPrompt('verbal'),
    g: () => tagPrompt('gesture'),
    r: () => {
      if (phaseRef.current === 'awaiting') playCurrentPrompt();
    },
    ' ': () => {
      if (phaseRef.current === 'awaiting') {
        finalizeTrial();
        advance();
      } else if (phaseRef.current === 'feedback') {
        advance();
      }
    },
    f: () => finishRound(true),
  });

  return (
    <div className="round-screen round-1">
      <div className="round-header">
        <Appu mood={mascot} size={142} />
      </div>

      <div className="round-meta">
        Trial {trial ? trial.trial_id : 0}/{trials.length} · {trial?.num_choices || 1} choice
        {trial?.num_choices === 1 ? '' : 's'}
      </div>

      <div className="card-stage" key={trialIdx}>
        {options.map((opt, i) => (
          <ObjectCard
            key={`${trialIdx}-${opt.key}`}
            option={opt}
            variant="photo"
            dim={wrongKeys.includes(opt.key)}
            selected={selectedKey === opt.key}
            showKey={showBar}
            onPick={() => handleSelection(opt.key)}
            innerRef={(el) => {
              cardRefs.current[i] = el;
            }}
          />
        ))}
      </div>

      <Stars show={showStars} />

      {phase === 'feedback' && (
        <div className="feedback-banner">മിടുക്കൻ / മിടുക്കി! ശരിയാണ്! ✨</div>
      )}

      <div className="trial-dots">
        {trials.map((t, i) => (
          <span
            key={t.trial_id}
            className={`trial-dot ${i < trialIdx ? 'done' : ''} ${i === trialIdx ? 'current' : ''} ${
              telemetryRef.current[i]?.first_attempt_correct ? 'correct' : ''
            }`}
          />
        ))}
      </div>

      <SavingOverlay show={saving} message="Saving Round 1…" />
      {savedError && <div className="alert bad floating">{savedError}</div>}
    </div>
  );
}
