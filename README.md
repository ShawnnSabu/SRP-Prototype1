# കളിപ്പാട്ടം · Kalippattam

A **local-first, full-screen diagnostic web app** for Manovikas Special Schools (Kollam, Kerala).
It collects structured behavioural, eye-gaze, vocalization and cognitive telemetry from children
with Down syndrome and intellectual disabilities using a discreet **Wizard-of-Oz facilitator** model.

Everything runs on `localhost`. No data ever leaves the laptop.

- **Child canvas:** large Malayalam picture cards, Appu the elephant mascot, warm cream palette, errorless learning.
- **Facilitator:** a slim bottom HUD with keyboard hotkeys, live webcam preview, gaze dot, mic level and REC timer.
- **Vision:** MediaPipe `FaceLandmarker` (478 landmarks + 52 blendshapes) for eye-gaze, head pose, smile, brow, jaw.
- **Voice:** Web Audio RMS envelope + adaptive voice-activity detection for onset latency and vocal attempts.
- **Recording:** independent `MediaRecorder` video and audio per round, uploaded to a local Express server.

---

## 1. Requirements

- **Node.js 18+** (tested on Node 22) and npm.
- A modern **Chromium-based browser** (Chrome / Edge). Firefox works but Web Speech Malayalam voices vary.
- A **webcam + microphone** at the top of the display.
- Optional: a Malayalam system voice for `ml-IN` (Windows "Nirmala UI" renders the script; TTS voice is
  not required if you drop in custom audio files).

---

## 2. Quick start

```powershell
npm install
npm run setup:assets     # copies MediaPipe wasm + downloads the face_landmarker.task model
npm run dev              # starts the local storage server (:4317) + Vite (:5173)
```

Open **http://127.0.0.1:5173** in Chrome/Edge.

> `setup:assets` makes the app fully offline. If it cannot download the model, the app automatically
> falls back to the MediaPipe CDN at runtime (requires internet on first load). See section 8.

### Production (single local server)

```powershell
npm run build
npm start                # http://127.0.0.1:4317
```

Press **F11** for full-screen kiosk mode.

---

## 3. Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Express storage server + Vite dev server (concurrently). |
| `npm run setup:assets` | Copy MediaPipe wasm from `node_modules` + download `face_landmarker.task` into `public/models`. |
| `npm run build` | Build the React app into `dist/`. |
| `npm start` | Serve `dist/` + the API from the Express server on port 4317. |
| `npm run server` | Run only the Express storage server. |

---

## 4. The session flow

1. **Setup** — choose the base output directory (with *Verify / Create*), Student ID and ability band;
   language is fixed to **Malayalam**; optionally test camera / mic / speaker / Malayalam voice.
2. **Round 1 · നോക്കൂ, കാണിക്കൂ (Look & Point)** — 6 trials: 1-choice baseline ×2, binary ×2,
   quadrant ×2. Measures first-gaze-to-target, dwell, gaze switches and selection latency.
3. **Round 2 · കാത്തിരിക്കാം, കണ്ടെത്താം (Wait or Help)** — 4 trials with 0 s / 3 s / 5 s delays,
   real-photo vs line-art exemplar swap, and rotating rewards (chime / voice praise / Appu dance).
4. **Round 3 · പറയൂ, കളിക്കൂ (Echo & Say)** — up to 10 open-ended vocal trials with a 5 s listening
   window, live mic meter and a 200 ms attention-decay curve.
5. **Summary** — one-page diagnostic card with layout / delay / speech / attention / reward recommendations
   and the exact local file paths that were saved.

Each round is recorded, uploaded and written **immediately when it ends**, so files are isolated and synced.

---

## 5. Facilitator hotkeys

| Key | Action |
| --- | --- |
| `1` `2` `3` `4` | Register the child's card selection (Round 1 & 2). |
| `Y` / `N` | Round 3: clear vocal attempt / no response. |
| `A` | Round 3: approximate sound. |
| `G` | Round 3: gesture only. |
| `C` | Round 3: clear attempt (alias of Y). |
| `H` / `V` / `G` | Tag **hand-over-hand** / **verbal** / **gesture** prompt on the current trial (R1 & R2). |
| `R` | Replay the current Malayalam prompt. |
| `Space` | Advance / skip the current trial. |
| `F` | Fatigue / frustration break — stops recording, saves files, jumps to summary. |
| `Tab` | Show / hide the facilitator bar. |

The facilitator bar also shows the live iris-gaze dot over the webcam preview, the mic dB bar,
the REC timer and the current save path.

---

## 6. Output folder structure

```
<ROOT_OUTPUT_DIRECTORY>/
├── round_1/
│   └── student_1/
│       ├── round_1_student_1_video.webm
│       ├── round_1_student_1_audio.webm
│       └── round_1_student_1_telemetry.json
├── round_2/…
├── round_3/…
└── master_summary.csv        # one aggregated analytical row appended per saved round
```

The telemetry JSON contains a `meta` block (student, band, language, files), the computed `summary`
and the full `telemetry` array (trial-by-trial samples, plus the Round 3 attention curve).

The CSV is UTF-8 with a BOM so Excel opens Malayalam/accents correctly.

---

## 7. Customizing content

### 7.1 Drop-in Malayalam voice recordings

All spoken audio is **Malayalam only**. Put optional recorded files in `public/audio/ml/`
(see the `README.txt` there).

- `<item_id>.mp3` → the spoken Malayalam word (Round 3 and the word portion of prompts).
- `<item_id>_prompt.mp3` → a full recorded Malayalam instruction sentence (Round 1 & 2).

Item IDs: `apple, mango, banana, ball, cat, dog, car, water, elephant, tree`.
If a file is missing, the app automatically falls back to the browser's `ml-IN` Web Speech voice,
so it is warm and audible even before studio recordings are added.

> English item names still appear as small text labels on the cards and in the facilitator telemetry
> /CSV reports, but they are **never spoken** — the child only ever hears Malayalam.

### 7.2 Pictures

Cards ship with vector illustrations in `src/components/Illustration.jsx` — crisp at any size and fully
offline. To use real photographs instead, drop a square PNG named after the item id into
`public/assets/` (e.g. `public/assets/apple.png`). It overrides the vector automatically; if missing,
the vector is used. See `public/assets/README.txt`.

To change the vocabulary or labels, edit `src/data/items.js`; audio filenames follow the same `id`.

### 7.3 Layout / timing

- Card positions: `.pos-*` rules in `src/index.css`.
- Round definitions (trial counts, delays, rewards): `src/data/trials.js`.
- Round 3 listening window: `LISTEN_MS` in `src/screens/Round3.jsx`.

---

## 8. Offline / MediaPipe notes

`npm run setup:assets` writes:

```
public/models/face_landmarker.task
public/models/wasm/{vision_wasm_internal.js,.wasm, vision_wasm_nosimd_internal.js,.wasm}
```

The app tries **local assets → local CPU → CDN GPU → CDN CPU** in that order. If you need to run with
zero internet on a fresh machine, run `setup:assets` once while online before the school session.

---

## 9. Troubleshooting

| Symptom | Fix |
| --- | --- |
| "Camera & microphone are required" | Allow browser permissions; close other apps using the camera; retry. |
| Gaze dot is mirrored / wrong side | Toggle the video mirror convention in `src/lib/gaze.js` (`const gazeX = clamp(1 - rawH)` → `clamp(rawH)`), then re-test the dot. |
| No mic level | Click anywhere / press a key once (AudioContext autoplay policy resumes on interaction). |
| TTS ignores Malayalam | Add a Malayalam system voice, or drop `.mp3` files into `public/audio/ml/`. |
| "Cannot write to the chosen folder" | The Express server isn't running, or the path is not writable. Use *Verify / Create*. |
| Model fails to load | Run `npm run setup:assets` while online, or allow the CDN fallback. |
| Gaze accuracy poor | Seat the child ~50–70 cm away, screen at eye level, even lighting, face clearly in frame. |

> Note: the browser mic also hears the speaker. For the cleanest vocal analysis use headphones on the
> child or keep prompts short — the voice-onset metric starts only **after** the prompt audio ends.

---

## 10. Privacy

All video, audio and telemetry are written only to the folder you select on the local machine.
There are no analytics, no telemetry uploads and no external API calls during a session.
