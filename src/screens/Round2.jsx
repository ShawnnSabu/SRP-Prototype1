import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSession } from '../state/SessionContext.jsx';
import { useRoundRecording } from '../hooks/useRoundRecording.js';
import { useHotkeys } from '../hooks/useHotkeys.js';
import { buildRound2Trials } from '../data/trials.js';
import { ITEMS } from '../data/items.js';
import { hitTest } from '../lib/gaze.js';
import {
  playPrompt,
  playChime,
  playDanceMusic,
  speakPraise,
  stopAllAudio,
} from '../lib/audioManager.js';
import { summarizeRound2 } from '../lib/summary.js';
import ObjectCard from '../components/ObjectCard.jsx';
import Appu from '../components/Appu.jsx';
import Stars from '../components/Stars.jsx';
import SavingOverlay from '../components/SavingOverlay.jsx';

const REWARD_BUBBLE = {
  chime: '⭐',
  voice_praise: 'അടിപൊളി!',
  dancing_mascot: '🎶',
};

export default function Round2({ onComplete, showBar, onHud }) {
  const { config, vision } = useSession();
  const { finish } = useRoundRecording(2);
  const trials = useMemo(() => buildRound2Trials(ITEMS), []);

  const [trialIdx, setTrialIdx] = useState(0);
  const [phase, setPhase] = useState('waiting');
  const [cueActive, setCueActive] = useState(false);
  const [selectedKey, setSelectedKey] = useState(null);
  const [wrongKeys, setWrongKeys] = useState([]);
  const [mascot, setMascot] = useState('idle');
  const [showStars, setShowStars] = useState(false);
  const [rewardBubble, setRewardBubble] = useState('');
  const [remaining, setRemaining] = useState(0);
  const [saving, setSaving] = useState(false);
  const [savedError, setSavedError] = useState(null);

  const trial = trials[trialIdx];
  const options = trial ? trial.options : [];

  const mountedRef = useRef(true);
  const phaseRef = useRef('waiting');
  const idxRef = useRef(0);
  const trialRef = useRef(null);
  const trialStartRef = useRef(0);
  const roundStartRef = useRef(0);
  const cardRefs = useRef([]);
  const rectsRef = useRef([]);
  const accRef = useRef(null);
  const attemptsRef = useRef([]);
  const promptTagRef = useRef('none');
  const answeredRef = useRef(false);
  const finalizedRef = useRef(false);
  const cueRef = useRef(null);
  const telemetryRef = useRef([]);
  const wrongKeysRef = useRef([]);
  const delayTimer = useRef(0);
  const rewardTimer = useRef(0);
  const repromptTimer = useRef(0);
  const finishedRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    roundStartRef.current = performance.now();
    return () => {
      mountedRef.current = false;
      clearTimeout(delayTimer.current);
      clearTimeout(rewardTimer.current);
      clearTimeout(repromptTimer.current);
      stopAllAudio();
    };
  }, []);

  function measureCards() {
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    rectsRef.current = cardRefs.current.slice(0, options.length).map((el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      return { x: r.left / w, y: r.top / h, w: r.width / w, h: r.height / h };
    });
  }

  function playCurrentPrompt() {
    const t = trialRef.current;
    if (!t) return;
    stopAllAudio();
    playPrompt(t.target).catch(() => {});
  }

  function startCue() {
    if (phaseRef.current === 'done' || phaseRef.current === 'reward') return;
    clearTimeout(delayTimer.current);
    const acc = accRef.current;
    const now = performance.now();
    cueRef.current = { ts: now };
    if (acc) {
      acc.startleBase = acc.baselineCount > 0 ? acc.baselineSum / acc.baselineCount : 0;
      acc.startleWindowEnd = now + 800;
      acc.startleMax = 0;
    }
    phaseRef.current = 'awaiting';
    setPhase('awaiting');
    setCueActive(true);
    setMascot('idle');
    playCurrentPrompt();
  }

  // Trial setup + silence delay.
  useEffect(() => {
    const t = trials[trialIdx];
    if (!t) return;
    trialRef.current = t;
    idxRef.current = trialIdx;
    finalizedRef.current = false;
    answeredRef.current = false;
    cueRef.current = null;
    clearTimeout(repromptTimer.current);
    setSelectedKey(null);
    setWrongKeys([]);
    wrongKeysRef.current = [];
    setCueActive(false);
    setShowStars(false);
    setRewardBubble('');
    setMascot('idle');
    attemptsRef.current = [];
    promptTagRef.current = 'none';
    cardRefs.current.length = t.options.length;
    trialStartRef.current = performance.now();
    accRef.current = {
      lastSample: performance.now(),
      baselineSum: 0,
      baselineCount: 0,
      startleBase: 0,
      startleMax: 0,
      startleWindowEnd: 0,
      gazeShift: null,
      rewardGaze: 0,
      peakSmile: 0,
    };
    onHud({ targetLabel: `${t.target.ml} / ${t.target.en}`, promptTag: 'none' });

    const raf = requestAnimationFrame(measureCards);
    const m = setTimeout(measureCards, 80);
    clearTimeout(delayTimer.current);
    clearTimeout(rewardTimer.current);

    if (t.delay_condition_sec > 0) {
      phaseRef.current = 'waiting';
      setPhase('waiting');
      delayTimer.current = setTimeout(() => {
        if (mountedRef.current) startCue();
      }, t.delay_condition_sec * 1000);
    } else {
      startCue();
    }

    const onResize = () => measureCards();
    window.addEventListener('resize', onResize);
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(m);
      clearTimeout(delayTimer.current);
      clearTimeout(rewardTimer.current);
      window.removeEventListener('resize', onResize);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [trialIdx]);

  // Countdown display for the facilitator during silent delays.
  useEffect(() => {
    if (phase !== 'waiting') return;
    const delayMs = (trialRef.current?.delay_condition_sec || 0) * 1000;
    const start = performance.now();
    setRemaining(delayMs / 1000);
    const id = setInterval(() => {
      const r = Math.max(0, delayMs - (performance.now() - start));
      setRemaining(r / 1000);
    }, 100);
    return () => clearInterval(id);
  }, [phase]);

  // Continuous gaze / affect sampler for the whole trial.
  useEffect(() => {
    const id = setInterval(() => {
      const m = vision.metricsRef.current;
      const acc = accRef.current;
      const t = trialRef.current;
      if (!m || !acc || !t) return;
      const now = performance.now();
      const dt = now - (acc.lastSample || now);
      acc.lastSample = now;
      const onScreen = m.faceDetected && m.direction !== 'off-screen';
      const arousal = (m.browFurrow || 0) + (m.eyeWide || 0);
      const ph = phaseRef.current;

      if (ph === 'waiting') {
        acc.baselineSum += arousal;
        acc.baselineCount += 1;
      }

      if (cueRef.current && acc.gazeShift == null && onScreen) {
        const idx = hitTest(rectsRef.current, m.gazeX, m.gazeY);
        if (idx >= 0 && t.options[idx]?.isTarget) {
          acc.gazeShift = now - cueRef.current.ts;
        }
      }

      if (acc.startleWindowEnd && now < acc.startleWindowEnd) {
        acc.startleMax = Math.max(acc.startleMax, arousal);
      }

      if (ph === 'reward') {
        if (onScreen) acc.rewardGaze += dt;
        if (m.smile > acc.peakSmile) acc.peakSmile = m.smile;
      }
    }, 100);
    return () => clearInterval(id);
  }, [trialIdx, vision]);

  function finalizeTrial() {
    if (finalizedRef.current) return;
    finalizedRef.current = true;
    const t = trialRef.current;
    const acc = accRef.current;
    if (!t || !acc) return;
    const attempts = attemptsRef.current;
    const first = attempts[0] || null;
    const correctAttempt = attempts.find((a) => a.correct) || null;
    const last = attempts.length ? attempts[attempts.length - 1] : null;
    const startleIndex = Math.max(0, (acc.startleMax || 0) - (acc.startleBase || 0));
    telemetryRef.current.push({
      trial_id: t.trial_id,
      delay_condition_sec: t.delay_condition_sec,
      visual_style: t.visual_style,
      target_item_ml: t.target.ml,
      target_item_en: t.target.en,
      target_position: t.target_position,
      language_order: t.language_order,
      reward_type: t.reward_type,
      answered_before_cue: answeredRef.current,
      cue_delay_actual_ms: cueRef.current ? Math.round(cueRef.current.ts - trialStartRef.current) : null,
      gaze_shift_on_cue_ms: acc.gazeShift == null ? null : Math.round(acc.gazeShift),
      post_reward_gaze_retention_ms: Math.round(acc.rewardGaze || 0),
      peak_smile: Math.round((acc.peakSmile || 0) * 1000) / 1000,
      startle_index: Math.round(startleIndex * 1000) / 1000,
      facilitator_selection_key: correctAttempt ? correctAttempt.key : last ? last.key : null,
      selection_latency_ms: first ? Math.round(first.latency_ms) : null,
      selection_latency_correct_ms: correctAttempt ? Math.round(correctAttempt.latency_ms) : null,
      first_attempt_correct: first ? !!first.correct : false,
      solved: !!correctAttempt,
      prompt_tag: promptTagRef.current,
      attempts: attempts.slice(),
    });
  }

  async function finishRound(endedEarly) {
    if (finishedRef.current) return;
    finishedRef.current = true;
    phaseRef.current = 'done';
    setPhase('done');
    stopAllAudio();
    clearTimeout(delayTimer.current);
    clearTimeout(rewardTimer.current);
    setSaving(true);
    const telemetry = {
      round: 2,
      startedAt: roundStartRef.current,
      endedAt: performance.now(),
      durationMs: Math.round(performance.now() - roundStartRef.current),
      startLanguage: config.startLanguage,
      endedEarly: !!endedEarly,
      trials: telemetryRef.current.slice(),
    };
    const summary = summarizeRound2(telemetry);
    try {
      const res = await finish(telemetry, summary);
      onComplete({ telemetry, summary, saved: res, endedEarly });
    } catch (e) {
      onComplete({ telemetry, summary, saved: null, savedError: e.message, endedEarly });
    }
  }

  function advance() {
    clearTimeout(delayTimer.current);
    clearTimeout(rewardTimer.current);
    clearTimeout(repromptTimer.current);
    stopAllAudio();
    phaseRef.current = 'transition';
    const next = idxRef.current + 1;
    if (next >= trials.length) finishRound(false);
    else setTrialIdx(next);
  }

  function startReward() {
    if (phaseRef.current === 'reward' || phaseRef.current === 'done') return;
    clearTimeout(delayTimer.current);
    phaseRef.current = 'reward';
    setPhase('reward');
    const t = trialRef.current;
    const reward = t?.reward_type || 'chime';
    const acc = accRef.current;
    if (acc) {
      acc.rewardGaze = 0;
      acc.peakSmile = 0;
    }
    stopAllAudio();
    setRewardBubble(REWARD_BUBBLE[reward] || '⭐');
    if (reward === 'chime') {
      setMascot('celebrate');
      setShowStars(true);
      playChime('correct');
    } else if (reward === 'voice_praise') {
      setMascot('clap');
      playChime('correct');
      speakPraise('അടിപൊളി!');
    } else {
      setMascot('dance');
      setShowStars(true);
      playDanceMusic(2400);
    }
    rewardTimer.current = setTimeout(() => {
      if (mountedRef.current && phaseRef.current === 'reward') {
        finalizeTrial();
        advance();
      }
    }, 2600);
  }

  function handleSelection(key) {
    const ph = phaseRef.current;
    if (ph !== 'waiting' && ph !== 'awaiting') return;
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
      during_delay: ph === 'waiting',
    });

    if (correct) {
      if (ph === 'waiting') answeredRef.current = true;
      setSelectedKey(key);
      startReward();
    } else {
      wrongKeysRef.current = [...wrongKeysRef.current, key];
      setWrongKeys(wrongKeysRef.current);
      playChime('soft');
      if (ph === 'awaiting') {
        clearTimeout(repromptTimer.current);
        repromptTimer.current = setTimeout(() => {
          if (mountedRef.current && phaseRef.current === 'awaiting') playCurrentPrompt();
        }, 650);
      }
    }
  }

  function tagPrompt(tag) {
    promptTagRef.current = tag;
    onHud({ targetLabel: trial ? `${trial.target.ml} / ${trial.target.en}` : '', promptTag: tag });
  }

  useHotkeys({
    '1': () => handleSelection(1),
    '2': () => handleSelection(2),
    h: () => tagPrompt('hand_over_hand'),
    v: () => tagPrompt('verbal'),
    g: () => tagPrompt('gesture'),
    r: () => {
      if (phaseRef.current === 'awaiting') playCurrentPrompt();
    },
    ' ': () => {
      const ph = phaseRef.current;
      if (ph === 'reward') {
        finalizeTrial();
        advance();
      } else if (ph === 'waiting' || ph === 'awaiting') {
        finalizeTrial();
        advance();
      }
    },
    f: () => finishRound(true),
  });

  return (
    <div className="round-screen round-2">
      <div className="round-header">
        <Appu mood={mascot} size={142} />
        {rewardBubble && phase === 'reward' && (
          <div className="reward-bubble">{rewardBubble}</div>
        )}
      </div>

      <div className="round-meta">
        Trial {trial ? trial.trial_id : 0}/{trials.length} · delay {trial?.delay_condition_sec || 0}s ·{' '}
        {trial?.visual_style === 'illustration' ? 'line-art' : 'photo'}
      </div>

      {showBar && phase === 'waiting' && (
        <div className="delay-indicator">
          <span className="delay-ring" /> silent wait · {remaining.toFixed(1)}s
        </div>
      )}

      <div className="card-stage" key={trialIdx}>
        {options.map((opt, i) => (
          <ObjectCard
            key={`${trialIdx}-${opt.key}`}
            option={opt}
            variant={trial.visual_style === 'illustration' ? 'illustration' : 'photo'}
            highlight={cueActive && opt.isTarget}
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

      {phase === 'reward' && trial?.reward_type === 'voice_praise' && (
        <div className="feedback-banner">അടിപൊളി! 🌟</div>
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

      <SavingOverlay show={saving} message="Saving Round 2…" />
      {savedError && <div className="alert bad floating">{savedError}</div>}
    </div>
  );
}
