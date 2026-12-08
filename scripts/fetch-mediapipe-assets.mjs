// Downloads / copies the MediaPipe FaceLandmarker runtime assets into /public/models
// so the app can run fully offline. Run with: npm run setup:assets
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import https from 'node:https';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const WASM_SRC = path.join(ROOT, 'node_modules', '@mediapipe', 'tasks-vision', 'wasm');
const PUBLIC_MODELS = path.join(ROOT, 'public', 'models');
const WASM_DEST = path.join(PUBLIC_MODELS, 'wasm');
const MODEL_URL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const MODEL_DEST = path.join(PUBLIC_MODELS, 'face_landmarker.task');

async function exists(p) {
  try {
    await fs.access(p);
    return true;
  } catch {
    return false;
  }
}

async function copyWasm() {
  if (!(await exists(WASM_SRC))) {
    console.warn('[assets] @mediapipe/tasks-vision wasm folder not found. Run `npm install` first.');
    return false;
  }
  await fs.mkdir(WASM_DEST, { recursive: true });
  const files = await fs.readdir(WASM_SRC);
  for (const f of files) {
    await fs.copyFile(path.join(WASM_SRC, f), path.join(WASM_DEST, f));
  }
  console.log(`[assets] Copied ${files.length} wasm files -> public/models/wasm`);
  return true;
}

function download(url, dest, redirects = 0) {
  return new Promise((resolve, reject) => {
    if (redirects > 5) return reject(new Error('Too many redirects'));
    https
      .get(url, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          return download(res.headers.location, dest, redirects + 1).then(resolve, reject);
        }
        if (res.statusCode !== 200) {
          res.resume();
          return reject(new Error(`HTTP ${res.statusCode}`));
        }
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', async () => {
          try {
            const buf = Buffer.concat(chunks);
            const tmp = dest + '.part';
            await fs.writeFile(tmp, buf);
            await fs.rename(tmp, dest);
            resolve(buf.length);
          } catch (e) {
            reject(e);
          }
        });
      })
      .on('error', reject);
  });
}

async function fetchModel() {
  if (await exists(MODEL_DEST)) {
    const st = await fs.stat(MODEL_DEST);
    if (st.size > 1_000_000) {
      console.log('[assets] face_landmarker.task already present.');
      return true;
    }
  }
  console.log('[assets] Downloading face_landmarker.task (this may take a moment)...');
  try {
    const size = await download(MODEL_URL, MODEL_DEST);
    console.log(`[assets] Downloaded model (${(size / 1e6).toFixed(1)} MB).`);
    return true;
  } catch (e) {
    console.warn(
      `[assets] Could not download model automatically (${e.message}).\n` +
        `         The app will fall back to the MediaPipe CDN at runtime.\n` +
        `         For full offline use, manually place face_landmarker.task in public/models/.`
    );
    return false;
  }
}

async function main() {
  await fs.mkdir(PUBLIC_MODELS, { recursive: true });
  await copyWasm();
  await fetchModel();
  console.log('[assets] Done.');
}

main().catch((e) => {
  console.error('[assets] Failed:', e);
  process.exitCode = 0;
});
