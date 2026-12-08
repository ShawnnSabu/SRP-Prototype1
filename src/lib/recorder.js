// Records the webcam video and microphone audio into two independent blobs,
// one pair per diagnostic round.

export function pickVideoMime() {
  const candidates = [
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  for (const m of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) return m;
  }
  return '';
}

export function pickAudioMime() {
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'];
  for (const m of candidates) {
    if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) return m;
  }
  return '';
}

export class RoundRecorder {
  constructor(videoStream, audioStream) {
    this.videoStream = videoStream;
    this.audioStream = audioStream;
    this.videoChunks = [];
    this.audioChunks = [];
    this.videoRec = null;
    this.audioRec = null;
    this.startTime = 0;
    this.started = false;
    this.videoMime = '';
    this.audioMime = '';
  }

  start() {
    if (this.started) return;
    this.started = true;
    this.startTime = performance.now();

    try {
      if (this.videoStream && this.videoStream.getVideoTracks().length) {
        const vStream = new MediaStream(this.videoStream.getVideoTracks());
        this.videoMime = pickVideoMime();
        this.videoRec = new MediaRecorder(vStream, this.videoMime ? { mimeType: this.videoMime } : undefined);
        this.videoRec.ondataavailable = (e) => {
          if (e.data && e.data.size) this.videoChunks.push(e.data);
        };
        this.videoRec.start(1000);
      }
    } catch (e) {
      console.warn('Video recorder failed to start:', e);
    }

    try {
      if (this.audioStream && this.audioStream.getAudioTracks().length) {
        const aStream = new MediaStream(this.audioStream.getAudioTracks());
        this.audioMime = pickAudioMime();
        this.audioRec = new MediaRecorder(aStream, this.audioMime ? { mimeType: this.audioMime } : undefined);
        this.audioRec.ondataavailable = (e) => {
          if (e.data && e.data.size) this.audioChunks.push(e.data);
        };
        this.audioRec.start(1000);
      }
    } catch (e) {
      console.warn('Audio recorder failed to start:', e);
    }
  }

  async stop() {
    if (!this.started) {
      return { videoBlob: null, audioBlob: null, durationMs: 0 };
    }
    this.started = false;
    const waitStop = (rec) =>
      new Promise((resolve) => {
        if (!rec || rec.state === 'inactive') return resolve();
        rec.onstop = () => resolve();
        try {
          rec.stop();
        } catch {
          resolve();
        }
      });

    await Promise.all([waitStop(this.videoRec), waitStop(this.audioRec)]);

    // Give the final dataavailable a tick to flush.
    await new Promise((r) => setTimeout(r, 60));

    const videoBlob = this.videoChunks.length
      ? new Blob(this.videoChunks, { type: this.videoMime || 'video/webm' })
      : null;
    const audioBlob = this.audioChunks.length
      ? new Blob(this.audioChunks, { type: this.audioMime || 'audio/webm' })
      : null;

    return {
      videoBlob,
      audioBlob,
      durationMs: performance.now() - this.startTime,
    };
  }
}
