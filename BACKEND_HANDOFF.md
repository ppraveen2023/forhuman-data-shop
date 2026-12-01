# ForHuman Data Shop: backend handoff

The front end is finished and runs on mock data. This document lists what the
backend needs to provide so it goes live, and the MCAP delivery format the client asked for.

- Shop page: `index.html` (configurator, availability, MCAP delivery spec, sample request)
- Benchmark page: `benchmark.html` (comparison with public datasets, QA metrics, model results)
- Plain HTML, CSS and JS. No build step and no framework.

## 1. Run it locally

```powershell
python -m http.server 8791 --directory forhuman-data-shop
```

Open http://localhost:8791. Add `?demo=1` to any page to fill every chart with
**fake** demo numbers for layout review (a red banner says so). Never share a `?demo=1` link.

## 2. File map

| File | What it does |
|---|---|
| `assets/js/config.js` | All content: products, layers, volume slider (100 h to 200k h), pricing, availability, MCAP topics, benchmark rows. `null` shows as "TBC" / "On quote". |
| `assets/js/api.js` | **The only file that talks to the backend.** Mock mode answers from `config.js`. With `apiBase` set, it calls the endpoints below. |
| `assets/js/shop.js` | Shop page logic |
| `assets/js/benchmark.js` | Benchmark page logic |
| `assets/js/preview.js` | Animated clip schematic in the configurator |
| `assets/js/common.js` | Formatting, header, draft banner |
| `assets/css/site.css` | Theme (matches www.forhuman.in) |

## 3. Going live

1. Build the endpoints in section 4.
2. In `assets/js/config.js` set `apiBase: "https://api.forhuman.in/v1"` (or whatever the URL is).
3. Allow CORS from the shop's domain, with credentials, for `GET` and `POST` with `Content-Type: application/json`.
4. Errors: return a non-2xx status with `{ "error": "message a user can read" }`. The UI shows it.
5. Set `showDraftBanner: false` once real figures are in.

Conventions: JSON, hours are **accepted hours after QA**, dates are ISO `YYYY-MM-DD`,
money is USD numbers (not strings). A value you do not know yet must be `null`, never a guess.

## 4. Endpoints

### GET /availability
Answers the client's question: total, available now, later tranches with tentative dates.
```json
{
  "asOf": "2026-12-01",
  "items": [
    { "id": "stereo_hand", "camera": "stereo", "label": "Stereo with 3D hand pose",
      "totalHours": 12000, "availableNowHours": 3000,
      "tranches": [ { "date": "2027-01-15", "hours": 4000 }, { "date": "2027-03-01", "hours": 5000 } ],
      "note": "" },
    { "id": "mono_hand", "camera": "mono", "label": "Mono with 3D hand pose", "...": "same shape" }
  ]
}
```
Rule: `availableNowHours + sum(tranches.hours) = totalHours`.

### GET /pricing
USD per accepted hour. Each array has one value per tier (same order as `tiers`).
```json
{
  "currency": "USD",
  "tiers": [ { "minHours": 0, "label": "Under 10k h" }, { "minHours": 10000, "label": "10k to 50k h" },
             { "minHours": 50000, "label": "50k to 100k h" }, { "minHours": 100000, "label": "100k to 200k h" } ],
  "base":   { "mono": [6, 5, 4, 3], "stereo": [10, 8, 6, 5] },
  "layers": { "head_pose": [2, 2, 1.5, 1], "hand_pose": [5, 4, 3.5, 3], "body_pose": [null, null, null, null],
              "depth": [3, 2.5, 2, 1.5], "captions": [3, 2.5, 2, 1.5], "dense_captions": [5, 4, 3.5, 3] },
  "formats": { "mcap": 0, "lerobot": 0, "raw": 0 }
}
```
If pricing should stay private, return all `null`: the UI then shows "On quote" everywhere.

### POST /quote
Body (a **Selection**, the same object is sent with every request below):
```json
{ "camera": "stereo", "layers": ["head_pose", "hand_pose", "dense_captions"],
  "hours": 5000, "format": "mcap" }
```
Rules the UI already enforces (re-check on the server): `depth` only with `stereo`;
`captions` and `dense_captions` are mutually exclusive; `hours` is between 100 and 200,000.

Response:
```json
{ "currency": "USD", "tier": { "minHours": 0, "label": "Under 10k h" }, "tierIndex": 0,
  "lines": [ { "id": "stereo", "label": "Raw stereo", "perHour": 10 },
             { "id": "hand_pose", "label": "3D hand pose", "perHour": 5 } ],
  "perHour": 15, "total": 75000 }
```
`perHour` and `total` are `null` if any line has no rate.

### POST /quote-requests
```json
{ "selection": { "...": "Selection" },
  "contact": { "name": "", "email": "", "company": "" },
  "neededBy": "2027-01-31", "notes": "", "source": "page URL" }
```
Response: `{ "id": "FHQ-261201-AB12", "status": "received" }`

### POST /sample-requests
```json
{ "contact": { "name": "", "email": "", "company": "" },
  "variants": ["stereo_hand", "mono_hand"], "format": "mcap",
  "sessionsPerVariant": 2, "useCase": "", "acceptedTerms": true, "source": "page URL" }
```
Response: `{ "id": "FHS-261201-CD34", "status": "received", "downloads": [] }`
`downloads` may later hold `{ "variant": "stereo_hand", "session": "fh_kitchen_0142", "mcapUrl": "...", "layoutUrl": "...", "expiresAt": "..." }`.

For both request endpoints:
- Save to a database (or CRM) and email praveen@forhuman.in with the full payload.
- Send the requester a confirmation email with the reference id.
- Spam: drop requests where the hidden field `website` is filled, rate-limit per IP,
  reject free-mail domains (gmail, yahoo, outlook, hotmail, icloud, proton, aol). The UI checks these too.

### GET /benchmarks
Same shape as `FH.config.benchmark` in `config.js`: `forhuman` row, `datasets[]`, `quality[]`
(`{ id, label, unit, value, better }`) and `models[]`
(`{ model, task, baseline, withForHuman, metric, note }`). An empty `models` array shows the
"report in progress" panel.

### GET /mcap-spec
Same shape as `FH.config.mcap` (`files[]`, `topics[]`). Optional: only needed if the topic list changes per batch.

## 5. Sample delivery (client requirement)

The client asked for **1 to 2 sessions per variant**, each as a pair with the **same base filename**:

```
fh_kitchen_0142.mcap
fh_kitchen_0142.layout.json
```

- Variants: `stereo_hand` (stereo + 3D hand pose) and `mono_hand` (mono + 3D hand pose).
- Serve via expiring signed URLs (e.g. R2 or S3, 7 days).
- Before sending: run `mcap doctor <file>.mcap`, then open both files in Foxglove and check the 3D panel, camera views and IMU plot all show data.

## 6. MCAP contents

One `.mcap` per capture session holding every synchronized, timestamped stream:
egocentric cameras, IMU / odometry, and full-body / hand skeletal tracking.

| Topic | Schema | Rate | When |
|---|---|---|---|
| `/cam/left/image` | `foxglove.CompressedImage` (or `foxglove.CompressedVideo`, H.264) | 30 Hz | always |
| `/cam/left/calibration` | `foxglove.CameraCalibration` | 1 Hz | always |
| `/cam/right/image`, `/cam/right/calibration` | same as left | 30 Hz / 1 Hz | stereo |
| `/imu` | `fh.Imu` (JSON schema) | 200 Hz+ | always |
| `/tf` | `foxglove.FrameTransforms` | 30 Hz | head pose |
| `/head/pose` | `foxglove.PoseInFrame` | 30 Hz | head pose |
| `/head/odometry` | `fh.Odometry` (JSON schema) | 30 Hz | head pose |
| `/hands/skeleton` | `foxglove.SceneUpdate` (spheres + lines, for the 3D panel) | 30 Hz | hand pose |
| `/hands/keypoints` | `fh.HandKeypoints` (JSON schema) | 30 Hz | hand pose |
| `/cam/left/hands_2d` | `foxglove.ImageAnnotations` | 30 Hz | hand pose |
| `/body/skeleton` | `foxglove.SceneUpdate` | 30 Hz | body pose |
| `/cam/depth` | `foxglove.RawImage` (32FC1, metres) | 30 Hz | depth |
| `/text/captions` | `fh.Caption` (JSON schema) | per segment | captions |
| `/text/steps` | `fh.Step` (JSON schema) | per step | dense captions |

Conventions:
- One clock for every stream. `log_time` and `publish_time` = capture time in nanoseconds.
- Frames: `world` (gravity-aligned, fixed at session start) -> `head` -> `cam_left`, `cam_right`, `imu`. Metres and radians.
- Hand keypoints: 21 per hand, MediaPipe order (0 wrist, 1-4 thumb, 5-8 index, 9-12 middle, 13-16 ring, 17-20 pinky), in metres in `cam_left`.
- Faces and PII removed before the file is written.

Custom message shapes (JSON schema encoding):
```json
// fh.Imu
{ "timestamp": { "sec": 0, "nsec": 0 }, "frame_id": "imu",
  "linear_acceleration": { "x": 0, "y": 0, "z": 9.81 }, "angular_velocity": { "x": 0, "y": 0, "z": 0 } }
// fh.HandKeypoints
{ "timestamp": { "sec": 0, "nsec": 0 }, "frame_id": "cam_left",
  "hands": [ { "side": "right", "confidence": 0.97,
               "keypoints": [ { "x": 0.1, "y": -0.05, "z": 0.42 } ],
               "keypoints_2d": [ { "u": 812, "v": 640 } ] } ] }
// fh.Caption
{ "start": { "sec": 0, "nsec": 0 }, "end": { "sec": 4, "nsec": 0 }, "task_id": "pour_water", "text": "Pouring water into a mug" }
// fh.Step
{ "start": { "sec": 0, "nsec": 0 }, "end": { "sec": 1, "nsec": 200000000 }, "hand": "left", "verb": "hold", "object": "bowl", "text": "hold the bowl" }
```

## 7. Layout file

`<session>.layout.json` is a Foxglove layout whose panels point at the topics above:
3D panel (follows `head`, shows `/tf`, `/head/pose`, `/hands/skeleton`, `/body/skeleton`),
image panels for each camera (with `/cam/left/hands_2d` as overlay), a plot of `/imu.linear_acceleration.{x,y,z}`,
and a raw-messages panel for captions.

The shop page already generates one from the user's selection (Delivery, Layout JSON tab,
"Download layout.json"). Use it as the template: the pipeline should write the same structure,
only including panels for topics that exist in that session's `.mcap`.

## 8. Hosting suggestion

The main site already uses Cloudflare (`website/wrangler.jsonc`). Simplest path: host these static
files on Cloudflare Pages (e.g. `shop.forhuman.in`), the API on a Worker with D1 for requests,
R2 for sample files and signed URLs. Any stack works as long as section 4 is met.

## 9. Still needed from ForHuman (not backend work)

- Real availability figures and tranche dates for stereo + hand pose and mono + hand pose
- Rate sheet (or decision to keep "On quote")
- ForHuman total hours
- QA metrics for the benchmark page, and any fine-tuning results
- Sample terms text (linked from the sample form)
- Confirm whether full-body skeleton is offered (currently "on request")
