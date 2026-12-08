import { useEffect, useMemo, useRef } from 'react';

// Real-time microphone level + adaptive voice-activity detection.
// Exposes live values through `ref.current` (db, rms, speaking, noiseFloor)
// so consumers can poll without triggering app-wide re-renders.
export function useAudioMeter(stream) {
  const ref = useRef({ db: -90, rms: 0, speaking: false, noiseFloor: -62 });

  useEffect(() => {
    if (!stream) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 1024;
    analyser.smoothingTimeConstant = 0.6;
    source.connect(analyser);
    const buf = new Float32Array(analyser.fftSize);

    // Audio contexts can start suspended under autoplay policy; resume on any
    // user interaction so the mic analyser produces real samples.
    const resume = () => {
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    };
    resume();
    window.addEventListener('pointerdown', resume);
    window.addEventListener('keydown', resume);

    let raf = 0;
    let floor = -62;
    let cancelled = false;

    const tick = () => {
      if (cancelled) return;
      analyser.getFloatTimeDomainData(buf);
      let sum = 0;
      for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
      const rms = Math.sqrt(sum / buf.length);
      const db = rms > 0 ? 20 * Math.log10(rms) : -100;

      if (db < floor) floor = floor * 0.95 + db * 0.05;
      else floor = floor * 0.995 + db * 0.005;
      floor = Math.max(-80, Math.min(-30, floor));

      const speaking = db > floor + 8 && db > -55;
      ref.current = { db, rms, speaking, noiseFloor: floor, ctxState: ctx.state };
      raf = requestAnimationFrame(tick);
    };
    tick();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('pointerdown', resume);
      window.removeEventListener('keydown', resume);
      try {
        source.disconnect();
      } catch {
        /* noop */
      }
      ctx.close().catch(() => {});
    };
  }, [stream]);

  return useMemo(() => ({ ref }), []);
}
