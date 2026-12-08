// Thin client for the local Express storage server.

async function jsonFetch(url, options) {
  const res = await fetch(url, options);
  const text = await res.text();
  let data;
  try {
    data = text ? JSON.parse(text) : {};
  } catch {
    data = { ok: false, error: text };
  }
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export async function health() {
  return jsonFetch('/api/health');
}

export async function verifyFolder(rootDir) {
  return jsonFetch('/api/verify-folder', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ rootDir }),
  });
}

export async function saveRound({ rootDir, round, studentId, metadata, telemetry, summary, videoBlob, audioBlob }) {
  const fd = new FormData();
  fd.append('rootDir', rootDir);
  fd.append('round', String(round));
  fd.append('studentId', studentId);
  fd.append('metadata', JSON.stringify(metadata || {}));
  fd.append('telemetry', JSON.stringify(telemetry || {}));
  fd.append('summary', JSON.stringify(summary || {}));
  if (videoBlob) {
    fd.append('video', videoBlob, `round_${round}_${studentId}_video.webm`);
  }
  if (audioBlob) {
    fd.append('audio', audioBlob, `round_${round}_${studentId}_audio.webm`);
  }
  return jsonFetch('/api/save-round', { method: 'POST', body: fd });
}

export async function openFolder(path) {
  return jsonFetch('/api/open-folder', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path }),
  });
}
