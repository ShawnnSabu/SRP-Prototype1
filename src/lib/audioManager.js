// Central audio orchestration. Every spoken prompt is Malayalam only:
// a pre-recorded Malayalam clip is preferred, with the Web Speech API (ml-IN)
// as a graceful fallback. UI chimes are language-neutral.

let currentHTMLAudio = null;
let audioCtx = null;

export function getAudioContext() {
  if (!audioCtx) {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
  return audioCtx;
}

export function stopAllAudio() {
  if (currentHTMLAudio) {
    try {
      currentHTMLAudio.pause();
    } catch {
      /* noop */
    }
    currentHTMLAudio = null;
  }
  if (window.speechSynthesis) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      /* noop */
    }
  }
}

function playFile(url) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const done = (ok) => {
      if (settled) return;
      settled = true;
      if (currentHTMLAudio === audio) currentHTMLAudio = null;
      ok ? resolve(true) : reject(new Error('audio failed'));
    };
    const audio = new Audio();
    audio.preload = 'auto';
    audio.src = url;
    currentHTMLAudio = audio;
    audio.onended = () => done(true);
    audio.onerror = () => done(false);
    audio.onabort = () => done(false);
    audio.play().catch(() => done(false));
    // Safety timeout so a missing file never blocks the flow.
    setTimeout(() => {
      if (!settled && audio.readyState === 0) done(false);
    }, 1500);
  });
}

async function tryPlay(paths) {
  for (const p of paths) {
    try {
      await playFile(p);
      return true;
    } catch {
      /* try next */
    }
  }
  return false;
}

function getVoicesAsync() {
  return new Promise((resolve) => {
    const synth = window.speechSynthesis;
    if (!synth) return resolve([]);
    const existing = synth.getVoices();
    if (existing && existing.length) return resolve(existing);
    let done = false;
    const handler = () => {
      if (done) return;
      done = true;
      resolve(synth.getVoices());
    };
    synth.addEventListener('voiceschanged', handler, { once: true });
    setTimeout(handler, 800);
  });
}

export function speakText(text) {
  return new Promise(async (resolve) => {
    const synth = window.speechSynthesis;
    if (!synth) return resolve(false);
    const voices = await getVoicesAsync();
    const match =
      voices.find((v) => v.lang && v.lang.toLowerCase().replace('_', '-') === 'ml-in') ||
      voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('ml'));

    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'ml-IN';
    u.rate = 0.88;
    u.pitch = 1.05;
    u.volume = 1;
    if (match) u.voice = match;
    let settled = false;
    const done = () => {
      if (settled) return;
      settled = true;
      resolve(true);
    };
    u.onend = done;
    u.onerror = done;
    synth.speak(u);
    // Hard safety timeout in case the engine never fires onend.
    setTimeout(done, Math.min(15000, 2500 + text.length * 90));
  });
}

// Full Malayalam instruction prompt for Round 1 & 2.
export async function playPrompt(item) {
  const base = `/audio/ml/${item.id}_prompt`;
  if (await tryPlay([`${base}.mp3`, `${base}.wav`, `${base}.ogg`])) return;
  await speakText(`ഇതാ ${item.ml}! ${item.ml} കാണിക്കൂ.`);
}

// Single Malayalam word prompt for Round 3.
export async function playWord(item) {
  const base = `/audio/ml/${item.id}`;
  if (await tryPlay([`${base}.mp3`, `${base}.wav`, `${base}.ogg`])) return;
  await speakText(item.ml);
}

export async function speakPraise(textMl) {
  await speakText(textMl);
}

// Gentle celebratory chime built with Web Audio (works offline).
export function playChime(kind = 'correct') {
  try {
    const ctx = getAudioContext();
    const now = ctx.currentTime;
    const notes =
      kind === 'correct'
        ? [523.25, 659.25, 783.99, 1046.5]
        : kind === 'soft'
        ? [392.0, 493.88]
        : [659.25, 523.25, 783.99, 659.25];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      const start = now + i * 0.11;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.42);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + 0.45);
    });
  } catch {
    /* audio may be unavailable */
  }
}

// Reward C: a short rhythmic loop for Appu's dance.
export function playDanceMusic(seconds = 2.4) {
  try {
    const ctx = getAudioContext();
    const notes = [523.25, 587.33, 659.25, 783.99, 659.25, 587.33, 523.25];
    const beat = 0.22;
    const now = ctx.currentTime;
    for (let i = 0; i < Math.floor(seconds / beat); i++) {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = notes[i % notes.length];
      const start = now + i * beat;
      gain.gain.setValueAtTime(0, start);
      gain.gain.linearRampToValueAtTime(0.14, start + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, start + beat * 0.9);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(start);
      osc.stop(start + beat);
    }
  } catch {
    /* noop */
  }
}
