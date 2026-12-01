/*
 * ForHuman Data Shop: front-end content and pricing config.
 *
 * Every value that is `null` renders as "TBC" (or "On quote" for prices).
 * Do NOT put guessed numbers here: this file is what the client sees.
 * When the backend is live (FH.config.apiBase set), the same shapes are
 * fetched from the API instead. See BACKEND_HANDOFF.md.
 */
window.FH = window.FH || {};

FH.config = {
  // Empty string = use this local file (mock mode). Set to e.g. "https://api.forhuman.in/v1"
  apiBase: "",

  // Shows the yellow "Draft: figures pending" bar while any key figure is null.
  showDraftBanner: true,

  contact: {
    email: "praveen@forhuman.in",
    phone: "+91 96008 71394",
    site: "www.forhuman.in",
  },

  // ---------------------------------------------------------------- products
  cameras: [
    {
      id: "mono",
      label: "Mono",
      spec: "Single 1080p head camera, 30 fps, full IMU",
    },
    {
      id: "stereo",
      label: "Stereo",
      spec: "Synchronized dual 1080p head cameras, full IMU, metric scale",
    },
  ],

  // `requires`: camera ids that support the layer. `group`: only one per group.
  layers: [
    { id: "head_pose", label: "Head pose / odometry", spec: "6-DoF camera trajectory in metres", requires: ["mono", "stereo"] },
    { id: "hand_pose", label: "3D hand pose", spec: "21 keypoints per hand, every frame", requires: ["mono", "stereo"] },
    { id: "body_pose", label: "Full-body skeleton", spec: "Upper and lower body joints, where the rig allows", requires: ["mono", "stereo"], onRequest: true },
    { id: "depth", label: "Metric depth", spec: "Per-frame depth from the stereo pair", requires: ["stereo"] },
    { id: "captions", label: "Captions + task segments", spec: "Clip summary, task labels, timestamps", requires: ["mono", "stereo"], group: "captions" },
    { id: "dense_captions", label: "Dense captions", spec: "Per-hand atomic steps with timestamps", requires: ["mono", "stereo"], group: "captions" },
  ],

  formats: [
    {
      id: "mcap",
      label: "MCAP + Foxglove layout",
      spec: "<session>.mcap and <session>.layout.json per session",
      default: true,
    },
    { id: "lerobot", label: "LeRobot dataset", spec: "Ready for GR00T and other VLA fine-tuning" },
    { id: "raw", label: "MP4 + JSON layers", spec: "Video files with one JSON file per annotation layer" },
  ],

  // Volume slider stops (hours). Max 200k.
  volumeStops: [100, 500, 1000, 5000, 10000, 25000, 50000, 100000, 200000],

  /*
   * USD per accepted hour. Leave null until the rate sheet is final.
   * tiers[i] applies when volume >= tiers[i].minHours.
   */
  pricing: {
    currency: "USD",
    tiers: [
      { minHours: 0, label: "Under 10k h" },
      { minHours: 10000, label: "10k to 50k h" },
      { minHours: 50000, label: "50k to 100k h" },
      { minHours: 100000, label: "100k to 200k h" },
    ],
    base: {
      mono: [null, null, null, null],
      stereo: [null, null, null, null],
    },
    layers: {
      head_pose: [null, null, null, null],
      hand_pose: [null, null, null, null],
      body_pose: [null, null, null, null],
      depth: [null, null, null, null],
      captions: [null, null, null, null],
      dense_captions: [null, null, null, null],
    },
    formats: { mcap: 0, lerobot: 0, raw: 0 },
  },

  // ---------------------------------------------------------- availability
  // Answers the client question: total volume, available now, later tranches.
  availability: [
    {
      id: "stereo_hand",
      camera: "stereo",
      label: "Stereo with 3D hand pose",
      totalHours: null,
      availableNowHours: null,
      tranches: [
        { date: null, hours: null },
        { date: null, hours: null },
      ],
      note: "",
    },
    {
      id: "mono_hand",
      camera: "mono",
      label: "Mono with 3D hand pose",
      totalHours: null,
      availableNowHours: null,
      tranches: [
        { date: null, hours: null },
        { date: null, hours: null },
      ],
      note: "",
    },
  ],

  // ------------------------------------------------------ MCAP delivery spec
  mcap: {
    files: [
      { name: "<session_name>.mcap", role: "Primary multimodal log: all synchronized, timestamped streams." },
      { name: "<session_name>.layout.json", role: "Foxglove layout pre-mapped to the topics in the .mcap file." },
    ],
    // Topics shown on the page. `when` = layer or camera id that adds the topic.
    topics: [
      { topic: "/cam/left/image", schema: "foxglove.CompressedImage", rate: "30 Hz", when: "always" },
      { topic: "/cam/left/calibration", schema: "foxglove.CameraCalibration", rate: "1 Hz", when: "always" },
      { topic: "/cam/right/image", schema: "foxglove.CompressedImage", rate: "30 Hz", when: "stereo" },
      { topic: "/cam/right/calibration", schema: "foxglove.CameraCalibration", rate: "1 Hz", when: "stereo" },
      { topic: "/imu", schema: "fh.Imu (JSON schema)", rate: "200 Hz+", when: "always" },
      { topic: "/tf", schema: "foxglove.FrameTransforms", rate: "30 Hz", when: "head_pose" },
      { topic: "/head/pose", schema: "foxglove.PoseInFrame", rate: "30 Hz", when: "head_pose" },
      { topic: "/head/odometry", schema: "fh.Odometry (JSON schema)", rate: "30 Hz", when: "head_pose" },
      { topic: "/hands/skeleton", schema: "foxglove.SceneUpdate", rate: "30 Hz", when: "hand_pose" },
      { topic: "/hands/keypoints", schema: "fh.HandKeypoints (JSON schema)", rate: "30 Hz", when: "hand_pose" },
      { topic: "/cam/left/hands_2d", schema: "foxglove.ImageAnnotations", rate: "30 Hz", when: "hand_pose" },
      { topic: "/body/skeleton", schema: "foxglove.SceneUpdate", rate: "30 Hz", when: "body_pose" },
      { topic: "/cam/depth", schema: "foxglove.RawImage (32FC1, metres)", rate: "30 Hz", when: "depth" },
      { topic: "/text/captions", schema: "fh.Caption (JSON schema)", rate: "per segment", when: "captions" },
      { topic: "/text/steps", schema: "fh.Step (JSON schema)", rate: "per step", when: "dense_captions" },
    ],
  },

  // ------------------------------------------------------------- benchmark
  // ForHuman row values: null = TBC. Public rows are from each dataset's own page.
  benchmark: {
    asOf: "December 2026",
    forhuman: {
      name: "ForHuman",
      hours: null,
      contributors: null,
      settings: "Homes, offices, industrial, public spaces",
      cameras: "Stereo + mono head-cams, UMI, custom rigs",
      handPose: "yes",
      headPose: "yes",
      bodyPose: "on request",
      depth: "yes",
      captions: "yes",
      commercial: "yes",
      license: "Commercial, per hour",
      format: "MCAP + Foxglove layout, LeRobot, MP4 + JSON",
      customCapture: "yes",
    },
    datasets: [
      {
        name: "Egocentric-10K (Build AI)",
        hours: 10000, contributors: 2138,
        settings: "Factories (85)", cameras: "Mono head-cam",
        handPose: "no", headPose: "no", bodyPose: "no", depth: "no", captions: "no",
        commercial: "yes", license: "Apache 2.0", format: "MP4 + JSON", customCapture: "no",
        source: "https://huggingface.co/datasets/builddotai/Egocentric-10K",
      },
      {
        name: "Build AI Shop",
        hours: null, contributors: null,
        settings: "Factories, workshops, trades", cameras: "Mono or stereo head-cam",
        handPose: "add-on", headPose: "add-on", bodyPose: "no", depth: "stereo", captions: "add-on",
        commercial: "yes", license: "Commercial, per hour", format: "Video + JSON layers", customCapture: "on request",
        source: "https://shop.build.ai/",
      },
      {
        name: "Ego4D",
        hours: 3670, contributors: 931,
        settings: "Daily life, 74 locations", cameras: "Mono head-cam (mixed devices)",
        handPose: "no", headPose: "partial", bodyPose: "no", depth: "no", captions: "yes",
        commercial: "no", license: "Ego4D license (non-commercial)", format: "MP4 + JSON", customCapture: "no",
        source: "https://ego4d-data.org/",
      },
      {
        name: "Ego-Exo4D",
        hours: 1286, contributors: 740,
        settings: "Skilled activities, 13 cities", cameras: "Aria glasses + exo cameras",
        handPose: "yes", headPose: "yes", bodyPose: "yes", depth: "no", captions: "yes",
        commercial: "no", license: "Ego-Exo4D license (non-commercial)", format: "VRS / MP4 + JSON", customCapture: "no",
        source: "https://ego-exo4d-data.org/",
      },
      {
        name: "EgoDex (Apple)",
        hours: 829, contributors: null,
        settings: "Tabletop, 194 tasks", cameras: "Apple Vision Pro",
        handPose: "yes", headPose: "yes", bodyPose: "upper body", depth: "no", captions: "yes",
        commercial: "no", license: "CC BY-NC-ND (research only)", format: "MP4 + HDF5", customCapture: "no",
        source: "https://github.com/apple/ml-egodex",
      },
      {
        name: "EPIC-KITCHENS-100",
        hours: 100, contributors: 37,
        settings: "Home kitchens (45)", cameras: "Mono head-cam",
        handPose: "no", headPose: "no", bodyPose: "no", depth: "no", captions: "yes",
        commercial: "no", license: "CC BY-NC 4.0", format: "MP4 / JPG + CSV", customCapture: "no",
        source: "https://epic-kitchens.github.io/",
      },
      {
        name: "HOT3D (Meta)",
        hours: 13.9, contributors: 19,
        settings: "Lab scenes, 33 objects", cameras: "Aria + Quest 3, multi-view",
        handPose: "yes", headPose: "yes", bodyPose: "no", depth: "no", captions: "no",
        commercial: "no", license: "Research license", format: "VRS + JSON", customCapture: "no",
        source: "https://facebookresearch.github.io/hot3d/",
      },
    ],

    // Quality metrics for ForHuman data. null = TBC (measured on a held-out set).
    quality: [
      { id: "mpjpe", label: "3D hand pose error (MPJPE)", unit: "mm", value: null, better: "lower" },
      { id: "hand_coverage", label: "Frames with both hands tracked", unit: "%", value: null, better: "higher" },
      { id: "sync", label: "Camera / IMU sync error", unit: "ms", value: null, better: "lower" },
      { id: "traj_drift", label: "Head trajectory drift", unit: "% of path", value: null, better: "lower" },
      { id: "caption_acc", label: "Caption accuracy (human-verified)", unit: "%", value: null, better: "higher" },
      { id: "pii", label: "Faces / PII removed before delivery", unit: "%", value: null, better: "higher" },
    ],

    // Downstream model results. Leave empty until an eval report exists.
    // Shape: { model, task, baseline, withForHuman, metric, note }
    models: [],
  },
};

/*
 * Demo values: ONLY used when the URL has ?demo=1, to review the layout.
 * They are clearly watermarked on screen and are not real ForHuman figures.
 */
FH.demo = {
  availability: {
    stereo_hand: { totalHours: 12000, availableNowHours: 3000, tranches: [{ date: "2027-01-15", hours: 4000 }, { date: "2027-03-01", hours: 5000 }] },
    mono_hand: { totalHours: 40000, availableNowHours: 15000, tranches: [{ date: "2027-01-15", hours: 10000 }, { date: "2027-02-15", hours: 15000 }] },
  },
  basePrice: { mono: [6, 5, 4, 3], stereo: [10, 8, 6, 5] },
  layerPrice: { head_pose: [2, 2, 1.5, 1], hand_pose: [5, 4, 3.5, 3], body_pose: [6, 5, 4, 3.5], depth: [3, 2.5, 2, 1.5], captions: [3, 2.5, 2, 1.5], dense_captions: [5, 4, 3.5, 3] },
  forhumanHours: 52000,
  quality: { mpjpe: 9.8, hand_coverage: 94, sync: 2, traj_drift: 0.8, caption_acc: 97, pii: 100 },
  models: [
    { model: "GR00T N1.7", task: "Pick and place (home)", baseline: 41, withForHuman: 58, metric: "success %", note: "Demo row" },
    { model: "GR00T N1.7", task: "Cloth folding", baseline: 22, withForHuman: 35, metric: "success %", note: "Demo row" },
  ],
};
