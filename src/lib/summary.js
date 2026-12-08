import { mean, median, round1, formatDuration } from './stats.js';

const REWARD_LABELS = {
  chime: 'Soft Bell Chime + Stars',
  voice_praise: 'Malayalam Voice Praise',
  dancing_mascot: 'Appu the Elephant Dance',
};

function accuracy(trials) {
  if (!trials.length) return 0;
  return mean(trials.map((t) => (t.first_attempt_correct ? 1 : 0)));
}

export function summarizeRound1(telemetry) {
  const trials = telemetry?.trials || [];
  const n = trials.length;
  const acc = accuracy(trials);

  const latencies = trials.map((t) => t.selection_latency_ms).filter((v) => Number.isFinite(v) && v > 0);
  const firstGazes = trials.map((t) => t.first_gaze_to_target_ms).filter((v) => Number.isFinite(v));
  const switches = trials.reduce((a, t) => a + (t.gaze_switches_count || 0), 0);

  const t2 = trials.filter((t) => t.num_choices === 2);
  const t4 = trials.filter((t) => t.num_choices === 4);
  const acc2 = accuracy(t2);
  const acc4 = accuracy(t4);

  let recommendedLayout;
  if (t2.length && t4.length && acc2 - acc4 >= 0.25) {
    recommendedLayout = '2-Choice Layout — gaze accuracy drops at 4 choices';
  } else if (t4.length && acc4 >= 0.6) {
    recommendedLayout = '4-Choice Layout — child manages quadrant choices';
  } else {
    recommendedLayout = '2-Choice Layout — clearer targets, steadier gaze';
  }

  const gazeDwell = mean(trials.map((t) => t.gaze_dwell_target_ms || 0));

  return {
    round: 1,
    trials: n,
    accuracy: round1(acc),
    avg_selection_latency_ms: round1(mean(latencies), 1),
    median_selection_latency_ms: round1(median(latencies), 1),
    avg_first_gaze_to_target_ms: round1(mean(firstGazes), 1),
    gaze_switches_total: switches,
    avg_gaze_dwell_target_ms: round1(gazeDwell, 1),
    accuracy_2choice: round1(acc2),
    accuracy_4choice: round1(acc4),
    recommended_layout: recommendedLayout,
    // Generic analytics fields for the master CSV.
    answered_before_cue_rate: '',
    avg_voice_onset_latency_ms: '',
    vocal_attempt_rate: '',
    attention_focus_seconds: '',
    recommended_delay: '',
    speech_readiness: '',
    attention_limit: '',
    best_reward: '',
  };
}

export function summarizeRound2(telemetry) {
  const trials = telemetry?.trials || [];
  const n = trials.length;
  const acc = accuracy(trials);

  const delayed = trials.filter((t) => t.delay_condition_sec > 0);
  const answeredRate = delayed.length ? mean(delayed.map((t) => (t.answered_before_cue ? 1 : 0))) : 0;

  const d3 = delayed.filter((t) => t.delay_condition_sec === 3);
  const d5 = delayed.filter((t) => t.delay_condition_sec === 5);
  const rate3 = d3.length ? mean(d3.map((t) => (t.answered_before_cue ? 1 : 0))) : 0;
  const rate5 = d5.length ? mean(d5.map((t) => (t.answered_before_cue ? 1 : 0))) : 0;

  let recommendedDelay;
  if (rate5 >= 0.5) recommendedDelay = '5-Second Delay — strong independent waiting';
  else if (rate3 >= 0.5) recommendedDelay = '3-Second Delay — child responds independently';
  else recommendedDelay = 'Immediate Cue — start with 0 s and build waiting';

  // Best reward by retention + smile affinity.
  const byReward = {};
  for (const t of trials) {
    const type = t.reward_type || 'chime';
    if (!byReward[type]) byReward[type] = { retention: [], smile: [], count: 0 };
    byReward[type].count += 1;
    if (Number.isFinite(t.post_reward_gaze_retention_ms)) byReward[type].retention.push(t.post_reward_gaze_retention_ms);
    if (Number.isFinite(t.peak_smile)) byReward[type].smile.push(t.peak_smile);
  }
  let bestRewardKey = 'voice_praise';
  let bestScore = -1;
  for (const [key, v] of Object.entries(byReward)) {
    const score = mean(v.retention) / 1000 + mean(v.smile) * 10;
    if (score > bestScore) {
      bestScore = score;
      bestRewardKey = key;
    }
  }

  const gazeShifts = trials.map((t) => t.gaze_shift_on_cue_ms).filter((v) => Number.isFinite(v));
  const startles = trials.map((t) => t.startle_index).filter((v) => Number.isFinite(v));
  const smiles = trials.map((t) => t.peak_smile).filter((v) => Number.isFinite(v));

  return {
    round: 2,
    trials: n,
    accuracy: round1(acc),
    answered_before_cue_rate: round1(answeredRate),
    independent_rate_3s: round1(rate3),
    independent_rate_5s: round1(rate5),
    avg_gaze_shift_on_cue_ms: round1(mean(gazeShifts), 1),
    avg_startle_index: round1(mean(startles), 3),
    peak_smile: round1(smiles.length ? Math.max(...smiles) : 0, 3),
    best_reward: REWARD_LABELS[bestRewardKey] || REWARD_LABELS.chime,
    best_reward_key: bestRewardKey,
    recommended_delay: recommendedDelay,
    avg_selection_latency_ms: '',
    avg_first_gaze_to_target_ms: '',
    gaze_switches_total: '',
    avg_voice_onset_latency_ms: '',
    vocal_attempt_rate: '',
    attention_focus_seconds: '',
    recommended_layout: '',
    speech_readiness: '',
    attention_limit: '',
  };
}

function computeAttentionFocusSeconds(curve) {
  if (!curve || curve.length === 0) return 0;
  const sorted = [...curve].sort((a, b) => a.timestamp_ms - b.timestamp_ms);
  const totalSec = sorted[sorted.length - 1].timestamp_ms / 1000;
  // Look for a stable look-away run (>= 3 samples / ~600 ms) after the first 3 s.
  let runStart = null;
  let runCount = 0;
  for (const s of sorted) {
    if (s.timestamp_ms < 3000) continue;
    if (!s.gaze_on_screen) {
      if (runStart === null) runStart = s.timestamp_ms;
      runCount += 1;
      if (runCount >= 3) return runStart / 1000;
    } else {
      runStart = null;
      runCount = 0;
    }
  }
  return totalSec;
}

export function summarizeRound3(telemetry) {
  const trials = telemetry?.trials || [];
  const n = trials.length;
  const curve = telemetry?.attention_decay_curve || [];

  const attemptedTrials = trials.filter(
    (t) =>
      t.facilitator_vocal_rating === 'clear_attempt' ||
      t.facilitator_vocal_rating === 'approximate_sound' ||
      t.attempted === true
  );
  const attemptRate = n ? attemptedTrials.length / n : 0;

  const onsets = trials.map((t) => t.voice_onset_latency_ms).filter((v) => Number.isFinite(v));
  const jawConfirmed = trials.filter((t) => t.jaw_open_confirmed).length;
  const smiles = curve.map((c) => c.smile).filter(Number.isFinite);

  const focusSeconds = computeAttentionFocusSeconds(curve);

  let speechReadiness;
  if (attemptRate >= 0.5) speechReadiness = 'Active Vocalizer — ready for speech practice';
  else if (attemptRate >= 0.15) speechReadiness = 'Emerging Vocalizer — encourage sound play';
  else speechReadiness = 'Touch/Gaze Mode Recommended — minimal vocal attempts';

  const onset = mean(onsets);

  return {
    round: 3,
    trials: n,
    vocal_attempt_rate: round1(attemptRate),
    avg_voice_onset_latency_ms: round1(onset, 1),
    jaw_open_confirmed_rate: round1(n ? jawConfirmed / n : 0),
    peak_smile: round1(smiles.length ? Math.max(...smiles) : 0, 3),
    attention_focus_seconds: round1(focusSeconds, 1),
    attention_limit: formatDuration(focusSeconds),
    speech_readiness: speechReadiness,
    avg_selection_latency_ms: '',
    avg_first_gaze_to_target_ms: '',
    gaze_switches_total: '',
    accuracy: '',
    answered_before_cue_rate: '',
    recommended_layout: '',
    recommended_delay: '',
    best_reward: '',
  };
}

export function summarizeRound(round, telemetry) {
  if (round === 1) return summarizeRound1(telemetry);
  if (round === 2) return summarizeRound2(telemetry);
  if (round === 3) return summarizeRound3(telemetry);
  return { round };
}
