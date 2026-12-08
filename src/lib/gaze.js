import { clamp } from './stats.js';

// MediaPipe Face Mesh landmark groups.
// Eyes are described by their corner landmarks for a horizontal ratio and
// upper/lower lid landmarks for a vertical ratio. Iris centres are 468-477.
const EYES = [
  { corners: [33, 133], vertical: [159, 145], iris: [468, 469, 470, 471, 472] },
  { corners: [362, 263], vertical: [386, 374], iris: [473, 474, 475, 476, 477] },
];

function centroid(landmarks, indices) {
  let x = 0;
  let y = 0;
  let z = 0;
  for (const i of indices) {
    const p = landmarks[i];
    if (!p) continue;
    x += p.x;
    y += p.y;
    z += p.z || 0;
  }
  const n = indices.length || 1;
  return { x: x / n, y: y / n, z: z / n };
}

function safe(v, fallback = 0.5) {
  return Number.isFinite(v) ? v : fallback;
}

function blendshapeMap(categories) {
  const map = {};
  for (const c of categories || []) {
    map[c.categoryName] = c.score;
  }
  return map;
}

function eulerFromMatrix(matrix) {
  const d = matrix?.data || matrix;
  if (!d || d.length < 16) return { pitch: 0, yaw: 0, roll: 0 };
  // Column-major 4x4 -> rotation elements.
  const r00 = d[0];
  const r10 = d[1];
  const r20 = d[2];
  const r21 = d[6];
  const r22 = d[10];
  const pitch = Math.atan2(r21, r22);
  const yaw = Math.atan2(-r20, Math.hypot(r21, r22));
  const roll = Math.atan2(r10, r00);
  const toDeg = (rad) => (rad * 180) / Math.PI;
  return { pitch: toDeg(pitch), yaw: toDeg(yaw), roll: toDeg(roll) };
}

export function defaultMetrics() {
  return {
    faceDetected: false,
    gazeX: 0.5,
    gazeY: 0.5,
    rawGazeX: 0.5,
    rawGazeY: 0.5,
    direction: 'off-screen',
    headYaw: 0,
    headPitch: 0,
    headRoll: 0,
    smile: 0,
    browFurrow: 0,
    browInnerUp: 0,
    eyeWide: 0,
    jawOpen: 0,
    ts: 0,
  };
}

// Compute eye-gaze direction, head pose and facial affect from one FaceLandmarker result.
export function computeGaze(landmarks, blendshapes, matrix) {
  const out = defaultMetrics();
  if (!landmarks || landmarks.length < 478) return out;

  // Two iris centroids.
  const irisCentroids = EYES.map((e) => centroid(landmarks, e.iris));
  const eyeCentroids = EYES.map((e) => centroid(landmarks, [...e.corners, ...e.vertical]));

  const hRatios = [];
  const vRatios = [];

  EYES.forEach((eye, eyeIndex) => {
    const eyeC = eyeCentroids[eyeIndex];
    // Pick the iris closest to this eye.
    let iris = irisCentroids[0];
    let best = Infinity;
    for (const ic of irisCentroids) {
      const dist = (ic.x - eyeC.x) ** 2 + (ic.y - eyeC.y) ** 2;
      if (dist < best) {
        best = dist;
        iris = ic;
      }
    }

    const cx = eye.corners.map((i) => landmarks[i]?.x).filter(Number.isFinite);
    const minX = Math.min(...cx);
    const maxX = Math.max(...cx);
    const spanX = maxX - minX;
    if (spanX > 1e-5) {
      hRatios.push(clamp((iris.x - minX) / spanX));
    }

    const top = landmarks[eye.vertical[0]]?.y;
    const bottom = landmarks[eye.vertical[1]]?.y;
    if (Number.isFinite(top) && Number.isFinite(bottom)) {
      const topY = Math.min(top, bottom);
      const bottomY = Math.max(top, bottom);
      const spanY = bottomY - topY;
      if (spanY > 1e-5) {
        vRatios.push(clamp((iris.y - topY) / spanY));
      }
    }
  });

  const rawH = safe(hRatios.reduce((a, b) => a + b, 0) / (hRatios.length || 1), 0.5);
  const rawV = safe(vRatios.reduce((a, b) => a + b, 0) / (vRatios.length || 1), 0.5);

  // Map camera-space ratios to on-screen normalized coordinates.
  // A child looking at the left of the screen moves their iris toward the
  // camera-right side of the eye, so the horizontal axis is mirrored.
  const gazeX = clamp(1 - rawH);
  const gazeY = clamp(rawV);

  let dir = 'center';
  if (gazeX < 0.06 || gazeX > 0.94 || gazeY < 0.04 || gazeY > 0.96) {
    dir = 'off-screen';
  } else {
    const h = gazeX < 0.38 ? 'left' : gazeX > 0.62 ? 'right' : 'center';
    const v = gazeY < 0.38 ? 'top' : gazeY > 0.62 ? 'bottom' : 'center';
    if (h === 'center' && v === 'center') dir = 'center';
    else if (h === 'center') dir = v;
    else if (v === 'center') dir = h;
    else dir = `${v}-${h}`;
  }

  const bs = blendshapeMap(blendshapes);
  const pose = eulerFromMatrix(matrix);

  out.faceDetected = true;
  out.gazeX = gazeX;
  out.gazeY = gazeY;
  out.rawGazeX = rawH;
  out.rawGazeY = rawV;
  out.direction = dir;
  out.headPitch = safe(pose.pitch, 0);
  out.headYaw = safe(pose.yaw, 0);
  out.headRoll = safe(pose.roll, 0);
  out.smile = ((bs.mouthSmileLeft || 0) + (bs.mouthSmileRight || 0)) / 2;
  out.browFurrow = ((bs.browDownLeft || 0) + (bs.browDownRight || 0)) / 2;
  out.browInnerUp = bs.browInnerUp || 0;
  out.eyeWide = ((bs.eyeWideLeft || 0) + (bs.eyeWideRight || 0)) / 2;
  out.jawOpen = bs.jawOpen || 0;
  return out;
}

// Return the index of the normalized rect containing the gaze point, else -1.
export function hitTest(rects, x, y) {
  if (!rects) return -1;
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i];
    if (!r) continue;
    if (x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h) return i;
  }
  return -1;
}
