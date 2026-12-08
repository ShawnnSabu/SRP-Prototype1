import express from 'express';
import cors from 'cors';
import multer from 'multer';
import fs from 'node:fs/promises';
import fssync from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT) || 4317;

const app = express();
app.use(cors());
app.use(express.json({ limit: '20mb' }));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 1024 * 1024 * 1024, fieldSize: 50 * 1024 * 1024 },
});

const CSV_COLUMNS = [
  'saved_at',
  'student_id',
  'round',
  'ability_band',
  'start_language',
  'trials',
  'accuracy',
  'avg_selection_latency_ms',
  'avg_first_gaze_to_target_ms',
  'gaze_switches_total',
  'answered_before_cue_rate',
  'avg_voice_onset_latency_ms',
  'vocal_attempt_rate',
  'peak_smile',
  'attention_focus_seconds',
  'recommended_layout',
  'recommended_delay',
  'speech_readiness',
  'attention_limit',
  'best_reward',
  'video_file',
  'audio_file',
  'telemetry_file',
];

function sanitizeSegment(value, fallback = 'unnamed') {
  const s = String(value ?? '').trim();
  if (!s) return fallback;
  return s.replace(/[^A-Za-z0-9._-]+/g, '_').replace(/^\.+/, '_').slice(0, 80) || fallback;
}

function rootDirFromInput(input) {
  const raw = String(input ?? '').trim();
  const base = raw ? raw : path.join(PROJECT_ROOT, 'session_recordings');
  return path.resolve(PROJECT_ROOT, base);
}

// Ensure a computed path never escapes the chosen root directory.
function safeJoin(root, ...segments) {
  const resolved = path.resolve(root, ...segments);
  const normalizedRoot = path.resolve(root);
  if (resolved !== normalizedRoot && !resolved.startsWith(normalizedRoot + path.sep)) {
    throw new Error('Resolved path escapes the root output directory.');
  }
  return resolved;
}

function csvEscape(value) {
  if (value === null || value === undefined) return '';
  const s = String(value);
  if (/[",\r\n]/.test(s)) return '"' + s.replace(/"/g, '""') + '"';
  return s;
}

function numberOrBlank(v) {
  if (v === null || v === undefined || v === '') return '';
  const n = Number(v);
  return Number.isFinite(n) ? Math.round(n * 1000) / 1000 : '';
}

async function appendSummaryRow(root, row) {
  const csvPath = path.join(root, 'master_summary.csv');
  let needsHeader = true;
  try {
    const stat = await fs.stat(csvPath);
    needsHeader = stat.size === 0;
  } catch {
    needsHeader = true;
  }
  const line = CSV_COLUMNS.map((c) => csvEscape(row[c])).join(',') + '\r\n';
  if (needsHeader) {
    // UTF-8 BOM helps Excel open Malayalam / accented text correctly.
    await fs.writeFile(csvPath, '\uFEFF' + CSV_COLUMNS.join(',') + '\r\n', 'utf8');
  }
  await fs.appendFile(csvPath, line, 'utf8');
  return csvPath;
}

function buildCsvRow({ summary = {}, metadata = {}, studentId, round, files }) {
  const get = (...keys) => {
    for (const k of keys) {
      if (summary[k] !== undefined && summary[k] !== null && summary[k] !== '') return summary[k];
    }
    return '';
  };
  return {
    saved_at: new Date().toISOString(),
    student_id: studentId,
    round,
    ability_band: metadata.abilityBand ?? '',
    start_language: metadata.startLanguage ?? '',
    trials: numberOrBlank(get('trials')),
    accuracy: numberOrBlank(get('accuracy')),
    avg_selection_latency_ms: numberOrBlank(get('avg_selection_latency_ms')),
    avg_first_gaze_to_target_ms: numberOrBlank(get('avg_first_gaze_to_target_ms')),
    gaze_switches_total: numberOrBlank(get('gaze_switches_total')),
    answered_before_cue_rate: numberOrBlank(get('answered_before_cue_rate')),
    avg_voice_onset_latency_ms: numberOrBlank(get('avg_voice_onset_latency_ms')),
    vocal_attempt_rate: numberOrBlank(get('vocal_attempt_rate')),
    peak_smile: numberOrBlank(get('peak_smile')),
    attention_focus_seconds: numberOrBlank(get('attention_focus_seconds')),
    recommended_layout: get('recommended_layout'),
    recommended_delay: get('recommended_delay'),
    speech_readiness: get('speech_readiness'),
    attention_limit: get('attention_limit'),
    best_reward: get('best_reward'),
    video_file: files.video,
    audio_file: files.audio,
    telemetry_file: files.telemetry,
  };
}

app.get('/api/health', (req, res) => {
  res.json({ ok: true, service: 'kalippattam-local', time: new Date().toISOString() });
});

app.post('/api/verify-folder', async (req, res) => {
  try {
    const root = rootDirFromInput(req.body?.rootDir);
    await fs.mkdir(root, { recursive: true });
    const probe = path.join(root, `.write_test_${Date.now()}`);
    await fs.writeFile(probe, 'ok', 'utf8');
    await fs.unlink(probe);
    res.json({ ok: true, resolvedPath: root, writable: true });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

app.post(
  '/api/save-round',
  upload.fields([
    { name: 'video', maxCount: 1 },
    { name: 'audio', maxCount: 1 },
  ]),
  async (req, res) => {
    try {
      const root = rootDirFromInput(req.body?.rootDir);
      const round = Number(req.body?.round);
      if (!Number.isInteger(round) || round < 1 || round > 3) {
        return res.status(400).json({ ok: false, error: 'round must be an integer 1..3' });
      }
      const studentId = sanitizeSegment(req.body?.studentId, 'student_1');

      let telemetry = {};
      let summary = {};
      let metadata = {};
      try {
        telemetry = JSON.parse(req.body?.telemetry || '{}');
      } catch {
        return res.status(400).json({ ok: false, error: 'telemetry is not valid JSON' });
      }
      try {
        summary = JSON.parse(req.body?.summary || '{}');
      } catch {
        summary = {};
      }
      try {
        metadata = JSON.parse(req.body?.metadata || '{}');
      } catch {
        metadata = {};
      }

      const dir = safeJoin(root, `round_${round}`, studentId);
      await fs.mkdir(dir, { recursive: true });

      const base = `round_${round}_${studentId}`;
      const videoName = `${base}_video.webm`;
      const audioName = `${base}_audio.webm`;
      const telemetryName = `${base}_telemetry.json`;

      const vFile = req.files?.video?.[0];
      const aFile = req.files?.audio?.[0];

      if (vFile && vFile.size > 0) {
        await fs.writeFile(path.join(dir, videoName), vFile.buffer);
      }
      if (aFile && aFile.size > 0) {
        await fs.writeFile(path.join(dir, audioName), aFile.buffer);
      }

      const fullTelemetry = {
        meta: {
          student_id: studentId,
          round,
          saved_at: new Date().toISOString(),
          metadata,
          files: {
            video: vFile && vFile.size > 0 ? `${base}_video.webm` : null,
            audio: aFile && aFile.size > 0 ? `${base}_audio.webm` : null,
            telemetry: telemetryName,
          },
        },
        summary,
        telemetry,
      };
      await fs.writeFile(
        path.join(dir, telemetryName),
        JSON.stringify(fullTelemetry, null, 2),
        'utf8'
      );

      const relative = {
        video: vFile && vFile.size > 0 ? `round_${round}/${studentId}/${videoName}` : '',
        audio: aFile && aFile.size > 0 ? `round_${round}/${studentId}/${audioName}` : '',
        telemetry: `round_${round}/${studentId}/${telemetryName}`,
      };

      const csvRow = buildCsvRow({ summary, metadata, studentId, round, files: relative });
      let csvPath;
      try {
        csvPath = await appendSummaryRow(root, csvRow);
      } catch (e) {
        console.warn('CSV append failed:', e.message);
      }

      res.json({
        ok: true,
        dir,
        files: {
          video: vFile && vFile.size > 0 ? path.join(dir, videoName) : null,
          audio: aFile && aFile.size > 0 ? path.join(dir, audioName) : null,
          telemetry: path.join(dir, telemetryName),
          summaryCsv: csvPath ?? null,
        },
        relative,
      });
    } catch (err) {
      console.error('save-round failed:', err);
      res.status(500).json({ ok: false, error: err.message });
    }
  }
);

app.post('/api/open-folder', async (req, res) => {
  try {
    const target = rootDirFromInput(req.body?.path);
    await fs.mkdir(target, { recursive: true });
    let cmd;
    let args;
    if (process.platform === 'win32') {
      cmd = 'explorer.exe';
      args = [target];
    } else if (process.platform === 'darwin') {
      cmd = 'open';
      args = [target];
    } else {
      cmd = 'xdg-open';
      args = [target];
    }
    const child = spawn(cmd, args, { detached: true, stdio: 'ignore' });
    child.unref();
    res.json({ ok: true, opened: target });
  } catch (err) {
    res.status(400).json({ ok: false, error: err.message });
  }
});

// Serve the built frontend for production (`npm run build` then `npm start`).
const dist = path.join(PROJECT_ROOT, 'dist');
if (fssync.existsSync(dist)) {
  app.use(express.static(dist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    // Missing asset files (e.g. optional audio clips) should 404, not return HTML.
    if (path.extname(req.path)) return res.status(404).end();
    res.sendFile(path.join(dist, 'index.html'));
  });
}

app.listen(PORT, '127.0.0.1', () => {
  console.log(`\n  Kalippattam local storage server`);
  console.log(`  -> http://127.0.0.1:${PORT}`);
  console.log(`  Default recordings folder: ${path.join(PROJECT_ROOT, 'session_recordings')}\n`);
});
