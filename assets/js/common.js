/* Shared helpers: formatting, header, draft banner. */
window.FH = window.FH || {};

FH.fmt = {
  hours(n) {
    if (n == null) return null;
    if (n >= 1e6) return +(n / 1e6).toFixed(n % 1e6 ? 1 : 0) + "M h";
    if (n >= 1e3) return +(n / 1e3).toFixed(n % 1e3 ? 1 : 0) + "k h";
    return n + " h";
  },
  hoursLong(n) {
    return n == null ? null : Number(n).toLocaleString("en-US") + " h";
  },
  money(n, cur) {
    if (n == null) return null;
    const opts = { style: "currency", currency: cur || "USD", maximumFractionDigits: n < 100 ? 2 : 0 };
    return new Intl.NumberFormat("en-US", opts).format(n);
  },
  compactMoney(n, cur) {
    if (n == null) return null;
    return new Intl.NumberFormat("en-US", { style: "currency", currency: cur || "USD", notation: "compact", maximumFractionDigits: 2 }).format(n);
  },
  date(iso) {
    if (!iso) return null;
    const d = new Date(iso + "T00:00:00");
    return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
  },
  num(n) {
    return n == null ? null : Number(n).toLocaleString("en-US");
  },
};

/** Returns HTML for a value, or the italic TBC marker. */
FH.val = function (v, fallback) {
  return v == null || v === "" ? '<span class="tbc">' + (fallback || "TBC") + "</span>" : String(v);
};

FH.esc = function (s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
};

FH.initChrome = function (opts) {
  // Mobile nav
  const toggle = document.querySelector(".nav-toggle");
  const nav = document.querySelector(".nav");
  if (toggle && nav) {
    toggle.addEventListener("click", () => {
      const open = nav.classList.toggle("open");
      toggle.setAttribute("aria-expanded", String(open));
    });
    nav.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => nav.classList.remove("open")));
  }

  // Draft / demo banner
  const bar = document.getElementById("draft-bar");
  if (!bar) return;
  if (FH.isDemo) {
    bar.className = "draft-bar demo";
    bar.textContent = "DEMO DATA: numbers on this page are placeholders for layout review only. Remove ?demo=1 before sharing.";
    bar.hidden = false;
  } else if (FH.config.showDraftBanner && opts && opts.hasPending) {
    bar.className = "draft-bar";
    bar.textContent = "DRAFT: some figures are still TBC. Fill them in assets/js/config.js or the API before sharing with clients.";
    bar.hidden = false;
  }

  // Active nav link on scroll
  const links = [...document.querySelectorAll('.nav a[href^="#"]')];
  const targets = links.map((a) => document.querySelector(a.getAttribute("href"))).filter(Boolean);
  if ("IntersectionObserver" in window && targets.length) {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          links.forEach((a) => a.classList.toggle("active", a.getAttribute("href") === "#" + e.target.id));
        });
      },
      { rootMargin: "-45% 0px -50% 0px" }
    );
    targets.forEach((t) => io.observe(t));
  }
};

FH.contactLine = function () {
  const c = FH.config.contact;
  return (
    '<a href="mailto:' + c.email + '">' + c.email + "</a> &middot; " +
    '<a href="tel:' + c.phone.replace(/\s/g, "") + '">' + c.phone + "</a>"
  );
};
