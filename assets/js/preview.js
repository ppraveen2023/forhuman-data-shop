/*
 * Animated preview of what a clip contains. It is a schematic, not footage:
 * layers switch on and off with the configurator selection.
 * Replace with real sample clips later (see BACKEND_HANDOFF.md, "Preview clips").
 */
window.FH = window.FH || {};

FH.Preview = function (canvas) {
  const ctx = canvas.getContext("2d");
  const W = 960, H = 600;
  let state = { camera: "stereo", layers: new Set(["hand_pose", "head_pose"]) };
  let t0 = performance.now();
  let raf = 0;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  resize();

  const ACC = "#ff5a0a", TXT = "#f4f3ee", MUT = "#a6a49c", LINE = "#2a2926";

  // Finger layout in hand-local units (wrist at 0,0, fingers point to -y).
  const FINGERS = [
    { base: [-34, -20], dir: -2.35, len: [22, 18, 15, 12] }, // thumb
    { base: [-20, -62], dir: -1.75, len: [26, 18, 14] },
    { base: [-4, -66], dir: -1.6, len: [28, 20, 15] },
    { base: [11, -63], dir: -1.45, len: [26, 18, 14] },
    { base: [24, -55], dir: -1.3, len: [20, 14, 11] },
  ];

  function handPoints(cx, cy, scale, rot, curl, mirror) {
    const m = mirror ? -1 : 1;
    const cos = Math.cos(rot), sin = Math.sin(rot);
    const tf = (x, y) => [cx + (x * m * cos - y * sin) * scale, cy + (x * m * sin + y * cos) * scale];
    const pts = [tf(0, 0)];
    const chains = [];
    FINGERS.forEach((f, fi) => {
      let [x, y] = fi === 0 ? [0, 0] : f.base;
      const chain = [0];
      if (fi !== 0) {
        pts.push(tf(x, y));
        chain.push(pts.length - 1);
      }
      let a = f.dir;
      const segs = fi === 0 ? f.len : f.len;
      segs.forEach((L, si) => {
        const bend = curl * (fi === 0 ? 0.35 : 0.55) * (si + 1);
        a += (fi === 0 ? -1 : 1) * bend * 0.35;
        const k = 1 - curl * 0.18 * (si + 1);
        x += Math.cos(a) * L * k;
        y += Math.sin(a) * L * k;
        pts.push(tf(x, y));
        chain.push(pts.length - 1);
      });
      chains.push(chain);
    });
    return { pts, chains };
  }

  function drawScene(ox, ow, t, disparity) {
    // "Footage": a dim workbench seen from the head.
    ctx.save();
    ctx.beginPath();
    ctx.rect(ox, 0, ow, H);
    ctx.clip();
    // Stereo: each eye shows the centre crop of the scene at full scale.
    ctx.translate(ox - (W - ow) / 2, 0);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#151412");
    g.addColorStop(0.45, "#1d1b18");
    g.addColorStop(1, "#0b0a09");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);

    // head bob shifts the whole view
    const bobX = Math.sin(t * 0.7) * 10 + disparity;
    const bobY = Math.sin(t * 1.1) * 6;
    ctx.translate(bobX, bobY);

    // table edge + grid
    ctx.strokeStyle = "#2c2a26";
    ctx.lineWidth = 1;
    for (let i = 0; i < 9; i++) {
      const y = 250 + i * i * 5.5;
      ctx.beginPath();
      ctx.moveTo(-40, y);
      ctx.lineTo(W + 40, y);
      ctx.stroke();
    }
    for (let i = -8; i <= 8; i++) {
      ctx.beginPath();
      ctx.moveTo(W / 2 + i * 30, 250);
      ctx.lineTo(W / 2 + i * 140, H + 20);
      ctx.stroke();
    }
    // objects: bowl (left), mug (right), board
    ctx.fillStyle = "#2b2824";
    ctx.beginPath();
    ctx.ellipse(330, 360, 92, 34, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#3a3631";
    ctx.beginPath();
    ctx.ellipse(330, 350, 80, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#4a4540";
    ctx.fillRect(600, 270, 58, 72);
    ctx.beginPath();
    ctx.ellipse(629, 270, 29, 9, 0, 0, Math.PI * 2);
    ctx.fillStyle = "#57514b";
    ctx.fill();
    ctx.strokeStyle = "#4a4540";
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(664, 304, 16, -1.2, 1.2);
    ctx.stroke();

    // depth overlay
    if (state.layers.has("depth")) {
      const dg = ctx.createLinearGradient(0, 140, 0, H);
      dg.addColorStop(0, "rgba(20,30,90,0.55)");
      dg.addColorStop(0.5, "rgba(140,40,120,0.35)");
      dg.addColorStop(1, "rgba(255,120,20,0.45)");
      ctx.fillStyle = dg;
      ctx.fillRect(-40, 0, W + 80, H);
    }

    // hands
    const reach = (Math.sin(t * 0.9) + 1) / 2; // 0..1
    const rx = 700 - reach * 60, ry = 520 - reach * 170;
    const right = handPoints(rx, ry, 1.35, -0.25 + reach * 0.15, 0.15 + reach * 0.7, false);
    const lx = 300 + Math.sin(t * 0.6) * 8, ly = 470 + Math.cos(t * 0.8) * 6;
    const left = handPoints(lx, ly, 1.35, 0.3, 0.55, true);

    // skin silhouettes (the "video")
    [right, left].forEach((hnd) => {
      ctx.strokeStyle = "rgba(150,120,100,0.55)";
      ctx.lineCap = "round";
      ctx.lineWidth = 22;
      hnd.chains.forEach((ch) => {
        ctx.beginPath();
        ch.forEach((i, k) => (k ? ctx.lineTo(...hnd.pts[i]) : ctx.moveTo(...hnd.pts[i])));
        ctx.stroke();
      });
      ctx.fillStyle = "rgba(150,120,100,0.55)";
      ctx.beginPath();
      ctx.arc(hnd.pts[0][0], hnd.pts[0][1] - 40, 40, 0, Math.PI * 2);
      ctx.fill();
    });

    // body / arms
    if (state.layers.has("body_pose")) {
      ctx.strokeStyle = "rgba(166,164,156,0.9)";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([6, 5]);
      [[right.pts[0], [860, 640], [930, 760]], [left.pts[0], [160, 650], [40, 760]]].forEach((arm) => {
        ctx.beginPath();
        ctx.moveTo(...arm[2]);
        ctx.lineTo(...arm[1]);
        ctx.lineTo(...arm[0]);
        ctx.stroke();
        arm.slice(0, 2).forEach((p) => {
          ctx.beginPath();
          ctx.arc(p[0], p[1], 5, 0, Math.PI * 2);
          ctx.fillStyle = MUT;
          ctx.fill();
        });
      });
      ctx.setLineDash([]);
    }

    // hand skeletons
    if (state.layers.has("hand_pose")) {
      [[right, ACC], [left, TXT]].forEach(([hnd, col]) => {
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        hnd.chains.forEach((ch) => {
          ctx.beginPath();
          ch.forEach((i, k) => (k ? ctx.lineTo(...hnd.pts[i]) : ctx.moveTo(...hnd.pts[i])));
          ctx.stroke();
        });
        hnd.pts.forEach((p, i) => {
          ctx.beginPath();
          ctx.arc(p[0], p[1], i === 0 ? 5 : 3.2, 0, Math.PI * 2);
          ctx.fillStyle = i === 0 ? col : "#000";
          ctx.fill();
          ctx.strokeStyle = col;
          ctx.lineWidth = 1.5;
          ctx.stroke();
        });
      });
    }
    ctx.restore();
  }

  function drawHUD(t, x, w) {
    // IMU sparkline (always present)
    ctx.save();
    ctx.font = "500 10px 'Martian Mono', monospace";
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(x + 12, 12, 150, 46);
    ctx.fillStyle = MUT;
    ctx.fillText("IMU  accel / gyro", x + 20, 27);
    ["#ff5a0a", "#f4f3ee", "#6f6d66"].forEach((c, k) => {
      ctx.strokeStyle = c;
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 0; i < 130; i++) {
        const v = Math.sin((t * 3 + i * 0.12) * (1 + k * 0.4) + k) * 7 + Math.sin(i * 0.9 + t * 9) * 1.5;
        const px = x + 20 + i, py = 44 + v * 0.8;
        i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      ctx.stroke();
    });
    ctx.restore();
  }

  function drawTrajectory(t) {
    if (!state.layers.has("head_pose")) return;
    const bx = W - 196, by = 14, bw = 182, bh = 132;
    ctx.save();
    ctx.fillStyle = "rgba(0,0,0,0.7)";
    ctx.strokeStyle = LINE;
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeRect(bx + 0.5, by + 0.5, bw, bh);
    ctx.font = "500 10px 'Martian Mono', monospace";
    ctx.fillStyle = MUT;
    ctx.fillText("HEAD POSE  top view, m", bx + 10, by + 18);
    // grid
    ctx.strokeStyle = "#1e1d1a";
    for (let i = 1; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(bx + i * 30, by + 26);
      ctx.lineTo(bx + i * 30, by + bh - 6);
      ctx.stroke();
    }
    const path = (s) => [bx + 90 + Math.sin(s * 0.5) * 55 + Math.sin(s * 1.3) * 10, by + 80 + Math.cos(s * 0.35) * 30];
    ctx.strokeStyle = ACC;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    for (let s = t - 9; s <= t; s += 0.05) {
      const [px, py] = path(s);
      s === t - 9 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
    }
    ctx.stroke();
    const [cx, cy] = path(t);
    const [nx, ny] = path(t + 0.05);
    const a = Math.atan2(ny - cy, nx - cx);
    ctx.fillStyle = TXT;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(a - 0.45) * 18, cy + Math.sin(a - 0.45) * 18);
    ctx.lineTo(cx + Math.cos(a + 0.45) * 18, cy + Math.sin(a + 0.45) * 18);
    ctx.closePath();
    ctx.globalAlpha = 0.35;
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, 3.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawCaptions(t) {
    const dense = state.layers.has("dense_captions");
    const plain = state.layers.has("captions");
    if (!dense && !plain) return;
    const reach = (Math.sin(t * 0.9) + 1) / 2;
    const lines = dense
      ? ["Left   steady the bowl on the counter", "Right  " + (reach > 0.6 ? "grasp the mug by the handle" : "reach toward the mug")]
      : ["Task: preparing a drink at a kitchen counter  ·  segment 03 / 07"];
    ctx.save();
    ctx.font = "500 13px 'Martian Mono', monospace";
    const h = 18 + lines.length * 22;
    ctx.fillStyle = "rgba(0,0,0,0.72)";
    ctx.fillRect(16, H - h - 16, W - 32, h);
    lines.forEach((l, i) => {
      ctx.fillStyle = i === 1 || !dense ? TXT : MUT;
      if (dense && i === 1) ctx.fillStyle = ACC;
      ctx.fillText(l, 30, H - h - 16 + 28 + i * 22);
    });
    ctx.restore();
  }

  function frame(now) {
    const t = reduce ? 1.2 : (now - t0) / 1000;
    ctx.clearRect(0, 0, W, H);
    if (state.camera === "stereo") {
      drawScene(0, W / 2 - 2, t, 14);
      drawScene(W / 2 + 2, W / 2 - 2, t, -14);
      ctx.fillStyle = "#000";
      ctx.fillRect(W / 2 - 2, 0, 4, H);
      ctx.font = "500 10px 'Martian Mono', monospace";
      ctx.fillStyle = MUT;
      ctx.fillText("L", W / 2 - 18, H - 12);
      ctx.fillText("R", W - 18, H - 12);
    } else {
      drawScene(0, W, t, 0);
    }
    drawHUD(t, 0, W);
    drawTrajectory(t);
    drawCaptions(t);
    if (!reduce) raf = requestAnimationFrame(frame);
  }

  function start() {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(frame);
  }

  // Pause when off-screen
  if ("IntersectionObserver" in window) {
    new IntersectionObserver((es) => es.forEach((e) => (e.isIntersecting ? start() : cancelAnimationFrame(raf)))).observe(canvas);
  } else start();

  return {
    set(next) {
      state = { camera: next.camera, layers: new Set(next.layers) };
      if (reduce) start();
    },
  };
};
