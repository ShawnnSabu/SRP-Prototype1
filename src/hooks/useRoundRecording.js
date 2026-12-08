import { useEffect, useRef } from 'react';
import { RoundRecorder } from '../lib/recorder.js';
import { saveRound } from '../lib/api.js';
import { useSession } from '../state/SessionContext.jsx';

// Starts a fresh video+audio recording when a round mounts and provides
// `finish(telemetry, summary)` to stop, upload and persist the round.
export function useRoundRecording(round) {
  const { stream, config } = useSession();
  const recRef = useRef(null);

  useEffect(() => {
    if (!stream) return;
    const rec = new RoundRecorder(stream, stream);
    rec.start();
    recRef.current = rec;
    return () => {
      const r = recRef.current;
      recRef.current = null;
      if (r) r.stop().catch(() => {});
    };
  }, [stream]);

  const finish = async (telemetry, summary) => {
    const rec = recRef.current;
    recRef.current = null;
    let blobs = { videoBlob: null, audioBlob: null, durationMs: 0 };
    if (rec) {
      try {
        blobs = await rec.stop();
      } catch {
        /* ignore recorder stop errors */
      }
    }
    const metadata = {
      abilityBand: config.abilityBand,
      startLanguage: config.startLanguage,
      sessionStartedAt: config.startedAt,
      videoRecorded: !!blobs.videoBlob,
      audioRecorded: !!blobs.audioBlob,
    };
    const res = await saveRound({
      rootDir: config.rootDir,
      round,
      studentId: config.studentId,
      metadata,
      telemetry,
      summary,
      videoBlob: blobs.videoBlob,
      audioBlob: blobs.audioBlob,
    });
    return { ...res, durationMs: blobs.durationMs };
  };

  return { finish };
}
