import { shuffle } from '../lib/stats.js';

export const POSITION_KEY = {
  center: 1,
  left: 1,
  right: 2,
  top_left: 1,
  top_right: 2,
  bottom_left: 3,
  bottom_right: 4,
};

function positionsFor(count) {
  if (count === 1) return ['center'];
  if (count === 2) return ['left', 'right'];
  return ['top_left', 'top_right', 'bottom_left', 'bottom_right'];
}

// Build a set of option cards for a trial with the target placed randomly.
function makeOptions(target, pool, count) {
  const distractorPool = shuffle(pool.filter((i) => i.id !== target.id));
  const chosen = [target, ...distractorPool.slice(0, count - 1)];
  const positions = shuffle(positionsFor(count));
  const shuffled = shuffle(chosen);
  const options = shuffled.map((item, i) => ({
    item,
    position: positions[i],
    key: POSITION_KEY[positions[i]],
    isTarget: item.id === target.id,
  }));
  options.sort((a, b) => a.key - b.key);
  return options;
}

// Number of answer choices per Round 1 trial; one trial per entry.
// Edit this list to change how many questions Round 1 asks.
export const ROUND1_COUNTS = [1, 1, 2, 2, 4, 4];

// Delay condition (seconds) per Round 2 trial; one trial per entry.
// Edit this list to change how many questions Round 2 asks.
export const ROUND2_CONDITIONS = [0, 0, 3, 5];

const REWARD_CYCLE = ['chime', 'voice_praise', 'dancing_mascot'];

export function buildRound1Trials(items) {
  const shuffled = shuffle(items);
  return ROUND1_COUNTS.map((count, idx) => {
    const target = shuffled[idx % shuffled.length];
    const options = makeOptions(target, items, count);
    return {
      trial_id: idx + 1,
      num_choices: count,
      target,
      options,
      language_order: 'ml_first',
      target_position: options.find((o) => o.isTarget)?.position || 'center',
    };
  });
}

export function buildRound2Trials(items) {
  const shuffled = shuffle(items);
  const seen = [];
  return ROUND2_CONDITIONS.map((delay, idx) => {
    const count = idx < 2 ? 1 : 2;
    let target;
    if (delay === 5 && seen.length) {
      target = seen[idx % seen.length];
    } else {
      target = shuffled[idx % shuffled.length];
    }
    if (!seen.find((s) => s.id === target.id)) seen.push(target);
    const options = makeOptions(target, items, count);
    return {
      trial_id: idx + 1,
      delay_condition_sec: delay,
      visual_style: delay === 5 ? 'illustration' : 'real_photo',
      reward_type: REWARD_CYCLE[idx % REWARD_CYCLE.length],
      target,
      options,
      language_order: 'ml_first',
      target_position: options.find((o) => o.isTarget)?.position || 'center',
    };
  });
}

export function buildRound3Trials(items) {
  const shuffled = shuffle(items);
  const trials = [];
  for (let i = 0; i < 10; i++) {
    const item = shuffled[i % shuffled.length];
    trials.push({
      trial_id: i + 1,
      item,
      language: 'ml',
    });
  }
  return trials;
}
