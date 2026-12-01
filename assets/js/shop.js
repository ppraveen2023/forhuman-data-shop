/* Shop page: configurator, availability, delivery spec, forms. */
(async function () {
  const cfg = FH.config;
  const $ = (s) => document.querySelector(s);
  const fmt = FH.fmt;

  // ------------------------------------------------------------- state
  const sel = {
    camera: "stereo",
    layers: ["head_pose", "hand_pose"],
    hours: cfg.volumeStops[2],
    format: (cfg.formats.find((f) => f.default) || cfg.formats[0]).id,
  };

  let pricing, availability, mcap;
  try {
    [pricing, availability, mcap] = await Promise.all([
      FH.api.getPricing(),
      FH.api.getAvailability(),
      FH.api.getMcapSpec(),
    ]);
  } catch (e) {
    document.querySelector("main").insertAdjacentHTML(
      "afterbegin",
      '<div class="draft-bar" style="color:#ff7a6a">Could not load shop data (' + FH.esc(e.message) + "). Please refresh or contact us.</div>"
    );
    return;
  }

  const hasPending =
    availability.items.some((a) => a.totalHours == null || a.availableNowHours == null) ||
    pricing.base.mono.some((v) => v == null);
  FH.initChrome({ hasPending });

  const preview = FH.Preview($("#preview-canvas"));

  // --------------------------------------------------------- hero stats
  function renderStats() {
    const total = availability.items.reduce((s, a) => (a.totalHours == null || s == null ? null : s + a.totalHours), 0);
    const now = availability.items.reduce((s, a) => (a.availableNowHours == null || s == null ? null : s + a.availableNowHours), 0);
    const tiles = [
      [fmt.hours(total), "Hours with hand pose"],
      [fmt.hours(now), "Ready to ship today"],
      ["21", "3D keypoints per hand, every frame"],
      ["MCAP", "+ Foxglove layout per session"],
    ];
    $("#hero-stats").innerHTML = tiles
      .map(([v, l]) => '<div class="stat"><div class="v">' + FH.val(v) + '</div><div class="l">' + l + "</div></div>")
      .join("");
  }

  // ------------------------------------------------------- configurator
  const tier = () => {
    let i = 0;
    pricing.tiers.forEach((t, k) => sel.hours >= t.minHours && (i = k));
    return i;
  };
  const priceTag = (arr) => {
    const v = arr ? arr[tier()] : null;
    return v == null ? "" : "+" + fmt.money(v, pricing.currency) + "/h";
  };

  function renderCamera() {
    $("#opt-camera").innerHTML = cfg.cameras
      .map((c) => {
        const base = pricing.base[c.id] ? pricing.base[c.id][tier()] : null;
        return (
          '<button type="button" class="choice" data-camera="' + c.id + '" aria-pressed="' + (sel.camera === c.id) + '">' +
          '<span class="t">' + c.label + '<span class="p">' + (base == null ? "" : fmt.money(base, pricing.currency) + "/h") + "</span></span>" +
          '<span class="s">' + c.spec + "</span></button>"
        );
      })
      .join("");
  }

  function renderLayers() {
    $("#opt-layers").innerHTML = cfg.layers
      .map((l) => {
        const ok = l.requires.includes(sel.camera);
        const on = ok && sel.layers.includes(l.id);
        return (
          '<button type="button" class="choice" role="checkbox" data-layer="' + l.id + '" aria-checked="' + on + '"' + (ok ? "" : " disabled") + ">" +
          '<span class="t"><span>' + l.label + (l.onRequest ? '<span class="tag">ON REQUEST</span>' : "") + "</span>" +
          '<span class="p">' + (ok ? priceTag(pricing.layers[l.id]) : "Stereo only") + "</span></span>" +
          '<span class="s">' + l.spec + "</span></button>"
        );
      })
      .join("");
  }

  function renderVolume() {
    const idx = cfg.volumeStops.indexOf(sel.hours);
    $("#opt-volume").max = cfg.volumeStops.length - 1;
    $("#opt-volume").value = idx;
    $("#vol-val").textContent = fmt.hours(sel.hours);
    $("#vol-tier").textContent = "Tier: " + pricing.tiers[tier()].label;
    $("#vol-ticks").innerHTML = cfg.volumeStops.map((v) => "<span>" + fmt.hours(v).replace(" h", "") + "</span>").join("");
  }

  function renderFormats() {
    $("#opt-format").innerHTML = cfg.formats
      .map(
        (f) =>
          '<button type="button" class="choice" data-format="' + f.id + '" aria-pressed="' + (sel.format === f.id) + '">' +
          '<span class="t">' + f.label + "</span><span class=\"s\">" + FH.esc(f.spec) + "</span></button>"
      )
      .join("");
  }

  function availabilityFor(camera) {
    return availability.items.find((a) => a.camera === camera);
  }

  function availabilityCheck() {
    const a = availabilityFor(sel.camera);
    if (!a || a.totalHours == null || a.availableNowHours == null) {
      return '<div class="avail-check">Availability for <b>' + (a ? a.label : sel.camera) + "</b>: " + FH.val(null) + ". We confirm hours and dates with your quote.</div>";
    }
    if (sel.hours <= a.availableNowHours) {
      return '<div class="avail-check ok"><b class="k">Available now.</b> ' + fmt.hours(sel.hours) + " of " + fmt.hours(a.availableNowHours) + " ready to ship.</div>";
    }
    if (sel.hours <= a.totalHours) {
      let cum = a.availableNowHours, by = null;
      for (const tr of a.tranches) {
        if (tr.hours == null) continue;
        cum += tr.hours;
        if (cum >= sel.hours) { by = tr.date; break; }
      }
      return (
        '<div class="avail-check partial"><b class="k">Partly now.</b> <b>' + fmt.hours(a.availableNowHours) + "</b> today, the rest " +
        (by ? "by <b>" + fmt.date(by) + "</b> (tentative)." : "in later tranches.") + "</div>"
      );
    }
    return (
      '<div class="avail-check partial"><b class="k">Custom collection.</b> ' + fmt.hours(sel.hours) + " is above current inventory (" +
      fmt.hours(a.totalHours) + "). Our capture teams record the difference to spec.</div>"
    );
  }

  async function renderSummary() {
    const q = await FH.api.quote(selectionPayload(), pricing);
    const lines = q.lines
      .map((l) => "<li><span>" + FH.esc(l.label) + "</span><span>" + (l.perHour == null ? '<span class="tbc">rate sheet</span>' : fmt.money(l.perHour, q.currency) + "/h") + "</span></li>")
      .join("");
    $("#summary").innerHTML =
      '<ul class="sum-lines">' + lines + "</ul>" +
      '<div class="sum-total"><div><div class="big">' +
      (q.total == null ? "On quote" : fmt.compactMoney(q.total, q.currency)) +
      '</div><div class="sub">' +
      (q.perHour == null ? "Rates per rate sheet, confirmed with your quote" : fmt.money(q.perHour, q.currency) + " per accepted hour &times; " + fmt.num(sel.hours) + " h") +
      "</div></div></div>" +
      availabilityCheck() +
      '<div class="sum-actions"><button class="btn btn-primary" id="btn-quote">Request quote</button><button class="btn btn-ghost" id="btn-samples">Get samples</button></div>';
    $("#btn-quote").onclick = openQuote;
    $("#btn-samples").onclick = () => {
      prefillSamples();
      $("#samples").scrollIntoView();
    };
  }

  function renderPreviewMeta() {
    const cam = cfg.cameras.find((c) => c.id === sel.camera);
    $("#pv-spec").textContent = cam.label.toUpperCase() + "  1080p  IMU";
    const leg = [["IMU", "#6f6d66"]];
    if (sel.layers.includes("hand_pose")) leg.push(["Right hand", "#ff5a0a"], ["Left hand", "#f4f3ee"]);
    if (sel.layers.includes("head_pose")) leg.push(["Head path", "#ff5a0a"]);
    if (sel.layers.includes("body_pose")) leg.push(["Arms", "#a6a49c"]);
    if (sel.layers.includes("depth")) leg.push(["Depth", "#8c2878"]);
    $("#pv-legend").innerHTML = leg.map(([n, c]) => '<span><i style="background:' + c + '"></i>' + n + "</span>").join("");
    preview.set({ camera: sel.camera, layers: sel.layers });
  }

  function selectionPayload() {
    return {
      camera: sel.camera,
      layers: sel.layers.slice(),
      hours: sel.hours,
      format: sel.format,
    };
  }

  function renderConfig() {
    renderCamera();
    renderLayers();
    renderVolume();
    renderFormats();
    renderPreviewMeta();
    renderSummary();
    renderTopics();
    renderLayoutJson();
  }

  // Events (delegated)
  $("#options").addEventListener("click", (e) => {
    const b = e.target.closest("button");
    if (!b || b.disabled) return;
    if (b.dataset.camera) {
      sel.camera = b.dataset.camera;
      sel.layers = sel.layers.filter((id) => cfg.layers.find((l) => l.id === id).requires.includes(sel.camera));
    } else if (b.dataset.layer) {
      const id = b.dataset.layer;
      const layer = cfg.layers.find((l) => l.id === id);
      if (sel.layers.includes(id)) sel.layers = sel.layers.filter((x) => x !== id);
      else {
        if (layer.group) sel.layers = sel.layers.filter((x) => (cfg.layers.find((l) => l.id === x) || {}).group !== layer.group);
        sel.layers.push(id);
      }
    } else if (b.dataset.format) {
      sel.format = b.dataset.format;
    } else return;
    renderConfig();
  });
  $("#opt-volume").addEventListener("input", (e) => {
    sel.hours = cfg.volumeStops[+e.target.value];
    renderVolume();
    renderCamera();
    renderLayers();
    renderSummary();
  });

  // ------------------------------------------------------- availability
  function renderAvailability() {
    $("#avail-grid").innerHTML = availability.items
      .map((a) => {
        const cam = cfg.cameras.find((c) => c.id === a.camera);
        const later = a.tranches.reduce((s, t) => (t.hours == null || s == null ? null : s + t.hours), 0);
        const known = a.totalHours != null && a.availableNowHours != null;
        const nowPct = known ? (a.availableNowHours / a.totalHours) * 100 : 0;
        const bar = known
          ? '<div class="bar" title="Now vs later"><span class="now" style="width:' + nowPct + '%"></span>' +
            a.tranches.map((t) => (t.hours == null ? "" : '<span class="later" style="width:' + (t.hours / a.totalHours) * 100 + '%"></span>')).join("") +
            "</div>"
          : '<div class="bar empty"></div>';
        const rows =
          '<li><span>Available now</span><span>' + FH.val(fmt.hoursLong(a.availableNowHours)) + "</span></li>" +
          a.tranches
            .map((t, i) => '<li><span class="d">Tranche ' + (i + 1) + " &middot; " + FH.val(fmt.date(t.date), "date TBC") + "</span><span>" + FH.val(fmt.hoursLong(t.hours)) + "</span></li>")
            .join("");
        return (
          '<article class="avail-card"><h3>' + FH.esc(a.label) + '</h3><div class="spec">' + cam.spec + "</div>" +
          '<div class="avail-nums">' +
          '<div><div class="v">' + FH.val(fmt.hours(a.totalHours)) + '</div><div class="l">Total</div></div>' +
          '<div><div class="v" style="color:var(--accent)">' + FH.val(fmt.hours(a.availableNowHours)) + '</div><div class="l">Now</div></div>' +
          '<div><div class="v">' + FH.val(fmt.hours(later)) + '</div><div class="l">Later</div></div>' +
          "</div>" + bar + '<ul class="timeline">' + rows + "</ul>" +
          (a.note ? '<p class="note">' + FH.esc(a.note) + "</p>" : "") +
          '<button class="btn btn-ghost btn-sm" style="margin-top:18px" data-pick="' + a.camera + '">Configure ' + cam.label.toLowerCase() + " + hand pose</button>" +
          "</article>"
        );
      })
      .join("");
    $("#avail-foot").textContent = "Dates after today are tentative. Hours are accepted hours after QA. Updated " + fmt.date(availability.asOf) + ".";
    $("#avail-grid").addEventListener("click", (e) => {
      const b = e.target.closest("[data-pick]");
      if (!b) return;
      sel.camera = b.dataset.pick;
      if (!sel.layers.includes("hand_pose")) sel.layers.push("hand_pose");
      renderConfig();
      $("#configure").scrollIntoView();
    });
  }

  // ----------------------------------------------------------- delivery
  function activeTopic(t) {
    if (t.when === "always") return true;
    if (t.when === "stereo") return sel.camera === "stereo";
    return sel.layers.includes(t.when);
  }
  function renderFiles() {
    $("#tp-files").innerHTML =
      '<div class="files">' +
      mcap.files
        .map((f) => {
          const json = f.name.endsWith(".json");
          return '<div class="file"><span class="ext' + (json ? " json" : "") + '">' + (json ? "JSON" : "MCAP") + "</span><div><code>" + FH.esc(f.name) + "</code><div>" + FH.esc(f.role) + "</div></div></div>";
        })
        .join("") +
      "</div>" +
      '<p class="note">Both files share the same base filename per session, e.g. fh_kitchen_0142.mcap and fh_kitchen_0142.layout.json. Timestamps are nanoseconds, one clock across all streams.</p>';
  }
  function renderTopics() {
    $("#tp-topics").innerHTML =
      '<div class="tbl-scroll"><table class="tbl"><thead><tr><th>Topic</th><th>Schema</th><th>Rate</th><th>Included</th></tr></thead><tbody>' +
      mcap.topics
        .map((t) => {
          const on = activeTopic(t);
          return '<tr class="' + (on ? "" : "off") + '"><td>' + t.topic + "</td><td>" + FH.esc(t.schema) + "</td><td>" + t.rate + "</td><td>" + (on ? '<span class="yes">yes</span>' : "not selected") + "</td></tr>";
        })
        .join("") +
      "</tbody></table></div>" +
      '<p class="note">Topics follow your selection above. Struck-through rows are added when you switch the matching layer on.</p>';
  }
  function buildLayout() {
    const stereo = sel.camera === "stereo";
    const configById = {
      "3D!scene": {
        followTf: "head",
        scene: {},
        topics: Object.fromEntries(
          mcap.topics.filter((t) => activeTopic(t) && /SceneUpdate|PoseInFrame|FrameTransforms/.test(t.schema)).map((t) => [t.topic, { visible: true }])
        ),
      },
      "Image!left": { imageMode: { imageTopic: "/cam/left/image", calibrationTopic: "/cam/left/calibration", annotations: sel.layers.includes("hand_pose") ? { "/cam/left/hands_2d": { visible: true } } : {} } },
      "Plot!imu": {
        paths: ["x", "y", "z"].map((a) => ({ value: "/imu.linear_acceleration." + a, enabled: true, timestampMethod: "receiveTime" })),
        showLegend: true,
      },
    };
    if (stereo) configById["Image!right"] = { imageMode: { imageTopic: "/cam/right/image", calibrationTopic: "/cam/right/calibration" } };
    if (sel.layers.includes("depth")) configById["Image!depth"] = { imageMode: { imageTopic: "/cam/depth" } };
    const textTopic = sel.layers.includes("dense_captions") ? "/text/steps" : sel.layers.includes("captions") ? "/text/captions" : null;
    if (textTopic) configById["RawMessages!text"] = { topicPath: textTopic, expansion: "all" };

    const images = Object.keys(configById).filter((k) => k.startsWith("Image!"));
    const imageCol = images.length === 1 ? images[0] : images.reduce((acc, k) => (acc ? { first: acc, second: k, direction: "column" } : k), null);
    const bottom = textTopic ? { first: "Plot!imu", second: "RawMessages!text", direction: "row" } : "Plot!imu";
    return {
      configById,
      globalVariables: {},
      userNodes: {},
      playbackConfig: { speed: 1 },
      layout: { first: { first: "3D!scene", second: imageCol, direction: "row", splitPercentage: 50 }, second: bottom, direction: "column", splitPercentage: 70 },
    };
  }
  function renderLayoutJson() {
    const json = JSON.stringify(buildLayout(), null, 2);
    $("#tp-layout").innerHTML =
      '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:14px;flex-wrap:wrap">' +
      '<span class="mono muted" style="font-size:11px">Generated from your selection. Panels map to the topics in the .mcap.</span>' +
      '<button type="button" class="btn btn-ghost btn-sm" id="dl-layout">Download layout.json</button></div>' +
      '<pre class="code">' + FH.esc(json).replace(/(&quot;[^&]+?&quot;)(?=:)/g, '<span class="k">$1</span>') + "</pre>";
    $("#dl-layout").onclick = () => {
      const blob = new Blob([json], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = "fh_session.layout.json";
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    };
  }
  document.querySelectorAll('.tab[role="tab"]').forEach((tab) =>
    tab.addEventListener("click", () => {
      document.querySelectorAll('.tab[role="tab"]').forEach((t) => {
        const on = t === tab;
        t.setAttribute("aria-selected", on);
        document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
      });
    })
  );

  // -------------------------------------------------------------- forms
  function emailOk(v) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
  }
  const freeMail = /@(gmail|yahoo|hotmail|outlook|icloud|proton|protonmail|aol)\./i;

  function recapHtml() {
    const cam = cfg.cameras.find((c) => c.id === sel.camera).label;
    const layers = sel.layers.map((id) => cfg.layers.find((l) => l.id === id).label).join(", ") || "Raw video only";
    const f = cfg.formats.find((x) => x.id === sel.format).label;
    return "<b>" + cam + "</b> &middot; " + fmt.hours(sel.hours) + "<br />Layers: " + layers + "<br />Format: " + f;
  }

  function openQuote() {
    $("#quote-recap").innerHTML = recapHtml();
    $("#quote-msg").textContent = "";
    $("#quote-dlg").showModal();
  }
  $("#quote-dlg").addEventListener("click", (e) => {
    if (e.target.matches("[data-close]") || e.target === $("#quote-dlg")) $("#quote-dlg").close();
  });

  async function submitForm(form, msgEl, build, send, okText) {
    const data = Object.fromEntries(new FormData(form).entries());
    msgEl.className = "form-msg";
    if (data.website) return; // honeypot
    if (!data.name || !data.company) return showErr(msgEl, "Please add your name and company.");
    if (!emailOk(data.email || "")) return showErr(msgEl, "Please use a valid email address.");
    if (freeMail.test(data.email)) return showErr(msgEl, "Please use your work or university email.");
    const btn = form.querySelector('button[type="submit"]');
    btn.disabled = true;
    msgEl.textContent = "Sending...";
    try {
      const res = await send(build(data));
      msgEl.className = "form-msg ok";
      msgEl.textContent = okText + " Reference " + res.id + ".";
      form.reset();
    } catch (err) {
      showErr(msgEl, "Could not send (" + err.message + "). Email " + cfg.contact.email + " instead.");
    } finally {
      btn.disabled = false;
    }
  }
  function showErr(el, m) {
    el.className = "form-msg err";
    el.textContent = m;
  }

  $("#quote-form").addEventListener("submit", (e) => {
    e.preventDefault();
    submitForm(
      e.target,
      $("#quote-msg"),
      (d) => ({
        selection: selectionPayload(),
        contact: { name: d.name, email: d.email, company: d.company },
        neededBy: d.neededBy || null,
        notes: d.notes || "",
        source: location.href,
      }),
      FH.api.submitQuoteRequest,
      "Thanks. We will reply within one business day."
    );
  });

  // Sample form
  const sampleVariants = new Set(["stereo_hand", "mono_hand"]);
  function renderSampleVariants() {
    $("#s-variants").innerHTML = availability.items
      .map((a) => '<button type="button" class="chip" data-v="' + a.id + '" aria-pressed="' + sampleVariants.has(a.id) + '">' + FH.esc(a.label) + "</button>")
      .join("");
  }
  $("#s-variants").addEventListener("click", (e) => {
    const b = e.target.closest("[data-v]");
    if (!b) return;
    sampleVariants.has(b.dataset.v) ? sampleVariants.delete(b.dataset.v) : sampleVariants.add(b.dataset.v);
    renderSampleVariants();
  });
  $("#s-format").innerHTML = cfg.formats.map((f) => '<option value="' + f.id + '">' + FH.esc(f.label) + "</option>").join("");
  function prefillSamples() {
    sampleVariants.clear();
    const a = availabilityFor(sel.camera);
    if (a) sampleVariants.add(a.id);
    renderSampleVariants();
    $("#s-format").value = sel.format;
  }
  $("#sample-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const msg = $("#sample-msg");
    if (!$("#s-terms").checked) return showErr(msg, "Please accept the sample terms.");
    if (!sampleVariants.size) return showErr(msg, "Pick at least one variant.");
    submitForm(
      e.target,
      msg,
      (d) => ({
        contact: { name: d.name, email: d.email, company: d.company },
        variants: [...sampleVariants],
        format: d.format,
        sessionsPerVariant: 2,
        useCase: d.useCase || "",
        acceptedTerms: true,
        source: location.href,
      }),
      FH.api.requestSamples,
      "Request received. We will email download links shortly."
    );
  });

  $("#contact-line").innerHTML = FH.contactLine();

  // -------------------------------------------------------------- init
  renderStats();
  renderAvailability();
  renderFiles();
  renderSampleVariants();
  renderConfig();

  // Content renders after data loads, so re-apply any #anchor in the URL.
  if (location.hash.length > 1) {
    const target = document.querySelector(location.hash);
    if (target) target.scrollIntoView();
  }
})();
