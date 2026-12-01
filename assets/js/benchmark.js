/* Benchmark page: comparison table, volume bars, quality metrics, model results. */
(async function () {
  const $ = (s) => document.querySelector(s);
  const fmt = FH.fmt;
  let bm;
  try {
    bm = await FH.api.getBenchmarks();
  } catch (e) {
    $("main").insertAdjacentHTML("afterbegin", '<div class="draft-bar" style="color:#ff7a6a">Could not load benchmark data (' + FH.esc(e.message) + ").</div>");
    return;
  }

  const us = Object.assign({ us: true }, bm.forhuman);
  const all = [us].concat(bm.datasets);
  const hasPending = us.hours == null || bm.quality.some((q) => q.value == null);
  FH.initChrome({ hasPending });

  // ------------------------------------------------------------- stats
  const tiles = [
    [fmt.hours(us.hours), "ForHuman hours"],
    [bm.datasets.filter((d) => d.commercial !== "yes").length + " of " + bm.datasets.length, "Public sets that are research only"],
    ["21", "3D keypoints per hand, every frame"],
    ["MCAP", "Native delivery, opens in Foxglove"],
  ];
  $("#bm-stats").innerHTML = tiles.map(([v, l]) => '<div class="stat"><div class="v">' + FH.val(v) + '</div><div class="l">' + l + "</div></div>").join("");

  // ------------------------------------------------------- comparison
  const cols = [
    ["hours", "Hours", (d) => FH.val(d.hours == null ? null : fmt.num(d.hours), d.us ? "TBC" : "not published")],
    ["contributors", "Wearers", (d) => FH.val(fmt.num(d.contributors), d.us ? "TBC" : "n/a")],
    ["settings", "Settings", (d) => FH.esc(d.settings)],
    ["cameras", "Capture", (d) => FH.esc(d.cameras)],
    ["handPose", "3D hand", (d) => mark(d.handPose)],
    ["headPose", "Head pose", (d) => mark(d.headPose)],
    ["bodyPose", "Body", (d) => mark(d.bodyPose)],
    ["depth", "Depth", (d) => mark(d.depth)],
    ["captions", "Captions", (d) => mark(d.captions)],
    ["license", "License", (d) => '<span class="' + (d.commercial === "yes" ? "yes" : "no") + '">' + FH.esc(d.license) + "</span>"],
    ["format", "Delivery", (d) => FH.esc(d.format)],
    ["customCapture", "Custom capture", (d) => mark(d.customCapture)],
  ];
  function mark(v) {
    if (v === "yes") return '<span class="yes">&#10003; yes</span>';
    if (v === "no" || !v) return '<span class="no">&mdash;</span>'.replace("&mdash;", "-");
    return '<span class="part">' + FH.esc(v) + "</span>";
  }

  const filters = [
    ["commercial", "Commercial use", (d) => d.commercial === "yes"],
    ["hand", "Has 3D hand pose", (d) => d.handPose === "yes" || d.handPose === "add-on"],
    ["head", "Has head pose", (d) => ["yes", "add-on"].includes(d.headPose)],
    ["custom", "Custom capture", (d) => d.customCapture && d.customCapture !== "no"],
  ];
  const active = new Set();

  function renderTools() {
    $("#cmp-tools").innerHTML = filters
      .map(([id, l]) => '<button type="button" class="chip" data-f="' + id + '" aria-pressed="' + active.has(id) + '">' + l + "</button>")
      .join("");
  }
  function renderTable() {
    const rows = all.filter((d) => d.us || filters.every(([id, , fn]) => !active.has(id) || fn(d)));
    $("#cmp-table").innerHTML =
      "<thead><tr><th>Dataset</th>" + cols.map((c) => "<th>" + c[1] + "</th>").join("") + "</tr></thead><tbody>" +
      rows
        .map(
          (d) =>
            '<tr class="' + (d.us ? "us" : "") + '"><td>' +
            (d.source ? '<a href="' + d.source + '" target="_blank" rel="noopener">' + FH.esc(d.name) + "</a>" : FH.esc(d.name)) +
            "</td>" + cols.map((c) => "<td>" + c[2](d) + "</td>").join("") + "</tr>"
        )
        .join("") +
      "</tbody>";
    const hidden = all.length - rows.length;
    $("#cmp-note").textContent =
      (hidden ? hidden + " dataset" + (hidden > 1 ? "s" : "") + " hidden by filters. " : "") +
      "Public figures as listed by each source, " + bm.asOf + ". Licenses summarised; read each license before use.";
  }
  $("#cmp-tools").addEventListener("click", (e) => {
    const b = e.target.closest("[data-f]");
    if (!b) return;
    active.has(b.dataset.f) ? active.delete(b.dataset.f) : active.add(b.dataset.f);
    renderTools();
    renderTable();
  });

  // ------------------------------------------------------- volume bars
  function renderBars() {
    const known = all.filter((d) => d.hours != null);
    const max = Math.max(...known.map((d) => d.hours), 10);
    const lg = (h) => Math.max(2, (Math.log10(h + 1) / Math.log10(max + 1)) * 100);
    const sorted = all.slice().sort((a, b) => (b.hours || (b.us ? Infinity : -1)) - (a.hours || (a.us ? Infinity : -1)));
    $("#bars").innerHTML = sorted
      .map((d) => {
        const unknown = d.hours == null;
        if (unknown && !d.us) {
          return '<div class="hbar"><span class="name">' + FH.esc(d.name) + '</span><div class="track"></div><span class="n"><span class="tbc">not published</span></span></div>';
        }
        return (
          '<div class="hbar' + (d.us ? " us" : "") + '"><span class="name">' + FH.esc(d.name) + "</span>" +
          '<div class="track"><div class="fill' + (unknown ? " unknown" : "") + '" style="width:' + (unknown ? 100 : lg(d.hours)) + '%"></div></div>' +
          '<span class="n">' + (unknown ? '<span class="tbc">TBC</span>' : fmt.hours(d.hours)) + "</span></div>"
        );
      })
      .join("");
  }

  // ---------------------------------------------------- quality metrics
  function renderMetrics() {
    $("#metrics").innerHTML = bm.quality
      .map(
        (q) =>
          '<div class="metric"><div class="l">' + FH.esc(q.label) + '</div><div class="v">' +
          (q.value == null ? '<span class="tbc" style="font-size:20px">TBC</span>' : q.value + '<span class="mono muted" style="font-size:14px"> ' + FH.esc(q.unit) + "</span>") +
          '</div><div class="b">' + (q.better === "lower" ? "Lower is better" : "Higher is better") + "</div></div>"
      )
      .join("");
  }

  // ------------------------------------------------------ model results
  function renderModels() {
    if (!bm.models.length) {
      $("#model-results").innerHTML =
        '<div class="empty-state"><p>Fine-tuning results on our data are being written up. Ask for the evaluation report and we will share it with the samples.</p>' +
        '<a class="btn btn-primary" href="index.html#samples">Request samples and eval report</a></div>';
      return;
    }
    $("#model-results").innerHTML =
      '<div class="tbl-scroll"><table class="tbl"><thead><tr><th>Model</th><th>Task</th><th>Without ForHuman</th><th>With ForHuman</th><th>Change</th></tr></thead><tbody>' +
      bm.models
        .map((m) => {
          const d = m.withForHuman - m.baseline;
          return (
            "<tr><td>" + FH.esc(m.model) + "</td><td>" + FH.esc(m.task) + "</td><td>" + m.baseline + " " + FH.esc(m.metric) + "</td><td>" + m.withForHuman + " " + FH.esc(m.metric) +
            '</td><td class="' + (d >= 0 ? "yes" : "no") + '">' + (d >= 0 ? "+" : "") + d.toFixed(1).replace(/\.0$/, "") + " pts</td></tr>"
          );
        })
        .join("") +
      "</tbody></table></div>";
  }

  function renderSources() {
    $("#source-list").innerHTML = bm.datasets
      .filter((d) => d.source)
      .map((d) => '<li><a href="' + d.source + '" target="_blank" rel="noopener">' + FH.esc(d.name) + "</a></li>")
      .join("");
  }

  renderTools();
  renderTable();
  renderBars();
  renderMetrics();
  renderModels();
  renderSources();
})();
