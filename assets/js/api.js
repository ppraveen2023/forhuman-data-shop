/*
 * ForHuman Data Shop: API layer.
 *
 * Every page talks to the backend ONLY through FH.api. In mock mode
 * (FH.config.apiBase === "") it answers from config.js. When the backend
 * is ready, set apiBase and each call goes to the matching endpoint below.
 * Request and response shapes are documented in BACKEND_HANDOFF.md.
 */
window.FH = window.FH || {};

(function () {
  const cfg = FH.config;
  const isDemo = new URLSearchParams(location.search).get("demo") === "1";
  FH.isDemo = isDemo;

  function clone(o) {
    return JSON.parse(JSON.stringify(o));
  }
  function wait(ms) {
    return new Promise((r) => setTimeout(r, ms));
  }

  async function http(method, path, body) {
    const res = await fetch(cfg.apiBase.replace(/\/$/, "") + path, {
      method,
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
      credentials: "include",
    });
    if (!res.ok) {
      let msg = res.status + " " + res.statusText;
      try {
        const j = await res.json();
        if (j && j.error) msg = j.error;
      } catch (e) { /* not JSON */ }
      throw new Error(msg);
    }
    return res.status === 204 ? null : res.json();
  }

  const live = () => Boolean(cfg.apiBase);

  // ----------------------------------------------------------- mock helpers
  function mockAvailability() {
    const rows = clone(cfg.availability);
    if (!isDemo) return rows;
    return rows.map((r) => Object.assign(r, FH.demo.availability[r.id] || {}));
  }

  function mockPricing() {
    const p = clone(cfg.pricing);
    if (isDemo) {
      p.base = clone(FH.demo.basePrice);
      p.layers = clone(FH.demo.layerPrice);
    }
    return p;
  }

  function tierIndex(pricing, hours) {
    let idx = 0;
    pricing.tiers.forEach((t, i) => {
      if (hours >= t.minHours) idx = i;
    });
    return idx;
  }

  /*
   * Price a selection. Returns perHour/total = null when any needed rate is
   * missing, so the UI shows "On quote" instead of a wrong number.
   */
  function priceSelection(pricing, sel) {
    const t = tierIndex(pricing, sel.hours);
    const lines = [];
    let missing = false;
    const base = (pricing.base[sel.camera] || [])[t];
    lines.push({ id: sel.camera, label: "Raw " + sel.camera, perHour: base ?? null });
    if (base == null) missing = true;
    sel.layers.forEach((id) => {
      const v = (pricing.layers[id] || [])[t];
      const layer = cfg.layers.find((l) => l.id === id);
      lines.push({ id, label: layer ? layer.label : id, perHour: v ?? null });
      if (v == null) missing = true;
    });
    const fmt = pricing.formats[sel.format] || 0;
    if (fmt) lines.push({ id: sel.format, label: "Format", perHour: fmt });
    const perHour = missing ? null : lines.reduce((s, l) => s + (l.perHour || 0), 0);
    return {
      currency: pricing.currency,
      tier: pricing.tiers[t],
      tierIndex: t,
      lines,
      perHour,
      total: perHour == null ? null : Math.round(perHour * sel.hours * 100) / 100,
    };
  }

  function makeRef(prefix) {
    const d = new Date();
    const stamp = d.toISOString().slice(2, 10).replace(/-/g, "");
    return prefix + "-" + stamp + "-" + Math.random().toString(36).slice(2, 6).toUpperCase();
  }

  // ------------------------------------------------------------------ API
  FH.api = {
    /** GET /availability */
    async getAvailability() {
      if (live()) return http("GET", "/availability");
      await wait(120);
      return { asOf: new Date().toISOString().slice(0, 10), items: mockAvailability() };
    },

    /** GET /pricing */
    async getPricing() {
      if (live()) return http("GET", "/pricing");
      await wait(80);
      return mockPricing();
    },

    /** POST /quote  body: Selection  ->  Quote */
    async quote(selection, pricingCache) {
      if (live()) return http("POST", "/quote", selection);
      return priceSelection(pricingCache || mockPricing(), selection);
    },

    /** POST /quote-requests  body: { selection, contact }  ->  { id, status } */
    async submitQuoteRequest(payload) {
      if (live()) return http("POST", "/quote-requests", payload);
      await wait(600);
      console.info("[mock] quote request", payload);
      return { id: makeRef("FHQ"), status: "received" };
    },

    /** POST /sample-requests  body: SampleRequest  ->  { id, status, downloads? } */
    async requestSamples(payload) {
      if (live()) return http("POST", "/sample-requests", payload);
      await wait(600);
      console.info("[mock] sample request", payload);
      return { id: makeRef("FHS"), status: "received", downloads: [] };
    },

    /** GET /benchmarks */
    async getBenchmarks() {
      if (live()) return http("GET", "/benchmarks");
      await wait(100);
      const b = clone(cfg.benchmark);
      if (isDemo) {
        b.forhuman.hours = FH.demo.forhumanHours;
        b.quality.forEach((q) => (q.value = FH.demo.quality[q.id] ?? null));
        b.models = clone(FH.demo.models);
      }
      return b;
    },

    /** GET /mcap-spec (topics and file naming). Static for now. */
    async getMcapSpec() {
      if (live()) return http("GET", "/mcap-spec");
      return clone(cfg.mcap);
    },
  };
})();
