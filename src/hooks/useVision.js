import { useEffect, useMemo, useRef, useState } from 'react';
import { FaceLandmarker, FilesetResolver } from '@mediapipe/tasks-vision';
import { computeGaze, defaultMetrics } from '../lib/gaze.js';

const FPS = 15;
const LOCAL_WASM = '/models/wasm';
const LOCAL_MODEL = '/models/face_landmarker.task';
const CDN_WASM = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm';
const CDN_MODEL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

async function createLandmarker() {
  const attempts = [
    { wasm: LOCAL_WASM, model: LOCAL_MODEL, delegate: 'GPU', label: 'local-gpu' },
    { wasm: LOCAL_WASM, model: LOCAL_MODEL, delegate: 'CPU', label: 'local-cpu' },
    { wasm: CDN_WASM, model: CDN_MODEL, delegate: 'GPU', label: 'cdn-gpu' },
    { wasm: CDN_WASM, model: CDN_MODEL, delegate: 'CPU', label: 'cdn-cpu' },
  ];
  let lastErr;
  for (const a of attempts) {
    try {
      const fileset = await FilesetResolver.forVisionTasks(a.wasm);
      const lm = await FaceLandmarker.createFromOptions(fileset, {
        baseOptions: { modelAssetPath: a.model, delegate: a.delegate },
        runningMode: 'VIDEO',
        numFaces: 1,
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: true,
      });
      console.info(`[vision] FaceLandmarker ready (${a.label})`);
      return lm;
    } catch (e) {
      lastErr = e;
      console.warn(`[vision] attempt ${a.label} failed:`, e?.message || e);
    }
  }
  throw lastErr || new Error('Could not initialise FaceLandmarker');
}

// Runs MediaPipe FaceLandmarker at ~15 FPS and updates a metrics ref.
// Live metrics are exposed through the ref (not state) so consumers can poll
// without re-rendering the whole app.
export function useVision(videoRef) {
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState(null);
  const metricsRef = useRef(defaultMetrics());
  const landmarkerRef = useRef(null);
  const rafRef = useRef(0);
  const lastVideoTime = useRef(-1);
  const lastInfer = useRef(0);
  const cancelledRef = useRef(false);

  useEffect(() => {
    cancelledRef.current = false;

    const inferOnce = () => {
      const video = videoRef.current;
      const lm = landmarkerRef.current;
      if (!video || !lm || video.readyState < 2 || video.videoWidth === 0) return;
      const now = performance.now();
      if (now - lastInfer.current < 1000 / FPS) return;
      if (video.currentTime === lastVideoTime.current) return;
      lastInfer.current = now;
      lastVideoTime.current = video.currentTime;

      let res;
      try {
        res = lm.detectForVideo(video, now);
      } catch {
        return;
      }

      let m;
      if (res && res.faceLandmarks && res.faceLandmarks.length) {
        m = computeGaze(
          res.faceLandmarks[0],
          res.faceBlendshapes?.[0]?.categories,
          res.facialTransformationMatrixes?.[0]
        );
      } else {
        m = { ...defaultMetrics() };
      }
      m.ts = now;
      metricsRef.current = m;
    };

    const loop = () => {
      if (cancelledRef.current) return;
      try {
        inferOnce();
      } catch {
        /* keep looping */
      }
      rafRef.current = requestAnimationFrame(loop);
    };

    (async () => {
      try {
        const lm = await createLandmarker();
        if (cancelledRef.current) {
          lm.close?.();
          return;
        }
        landmarkerRef.current = lm;
        setStatus('running');
        loop();
      } catch (e) {
        console.error('[vision] init failed', e);
        setError(e?.message || String(e));
        setStatus('error');
      }
    })();

    return () => {
      cancelledRef.current = true;
      cancelAnimationFrame(rafRef.current);
      landmarkerRef.current?.close?.();
      landmarkerRef.current = null;
    };
  }, [videoRef]);

  return useMemo(() => ({ status, error, metricsRef }), [status, error]);
}
