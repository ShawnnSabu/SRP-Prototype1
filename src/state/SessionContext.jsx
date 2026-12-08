import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useVision } from '../hooks/useVision.js';
import { useAudioMeter } from '../hooks/useAudioMeter.js';

const SessionContext = createContext(null);

export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used within SessionProvider');
  return ctx;
}

export function SessionProvider({ config, children }) {
  const [stream, setStream] = useState(null);
  const [mediaError, setMediaError] = useState(null);
  const [attempt, setAttempt] = useState(0);
  const videoRef = useRef(null);

  const vision = useVision(videoRef);
  const meter = useAudioMeter(stream);

  useEffect(() => {
    let cancelled = false;
    let localStream = null;
    setMediaError(null);

    (async () => {
      try {
        const s = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' },
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false },
        });
        if (cancelled) {
          s.getTracks().forEach((t) => t.stop());
          return;
        }
        localStream = s;
        setStream(s);
      } catch (e) {
        try {
          const s = await navigator.mediaDevices.getUserMedia({ audio: true });
          if (cancelled) {
            s.getTracks().forEach((t) => t.stop());
            return;
          }
          localStream = s;
          setMediaError('Camera unavailable — running in audio-only mode. Gaze telemetry will be empty.');
          setStream(s);
        } catch (e2) {
          if (!cancelled) setMediaError(e2?.message || String(e2));
        }
      }
    })();

    return () => {
      cancelled = true;
      if (localStream) localStream.getTracks().forEach((t) => t.stop());
    };
  }, [attempt]);

  useEffect(() => {
    const v = videoRef.current;
    if (v && stream) {
      v.srcObject = stream;
      v.play().catch(() => {});
    }
  }, [stream]);

  const reacquire = useCallback(() => {
    setStream(null);
    setAttempt((a) => a + 1);
  }, []);

  const value = useMemo(
    () => ({ config, stream, videoRef, vision, meter, mediaError, reacquire }),
    [config, stream, videoRef, vision, meter, mediaError, reacquire]
  );
  return (
    <SessionContext.Provider value={value}>
      {children}
      <video ref={videoRef} className="processing-video" autoPlay playsInline muted />
    </SessionContext.Provider>
  );
}
