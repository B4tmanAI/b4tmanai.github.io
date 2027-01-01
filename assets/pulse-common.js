/* Pulse UI — yhteinen apukirjasto julkisille sivuille (teema, välilehdet, CSP-turvalliset apurit). */
(function (global) {
  "use strict";

  function applyStyle(node, cssText) {
    if (!node || !cssText || typeof cssText !== "string") return;
    for (const part of cssText.split(";")) {
      const idx = part.indexOf(":");
      if (idx <= 0) continue;
      const prop = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      if (prop && val) node.style.setProperty(prop, val);
    }
  }

  function safeUrl(u) {
    return typeof u === "string" && /^https?:\/\/[^\s<>"']+$/i.test(u.trim()) ? u.trim() : "";
  }

  function fmtUpdated(d) {
    if (!(d instanceof Date) || Number.isNaN(d.getTime())) return "";
    const pad = (n) => String(n).padStart(2, "0");
    return `Päivitetty ${d.getDate()}.${d.getMonth() + 1}. klo ${pad(d.getHours())}.${pad(d.getMinutes())}`;
  }

  function initTheme(opts) {
    const cfg = opts || {};
    const buttonId = cfg.buttonId || "themeBtn";
    const storageKey = cfg.storageKey || "tk-theme";
    const mqDark = global.matchMedia("(prefers-color-scheme: dark)");

    function syncColorScheme(val) {
      const meta = document.querySelector('meta[name="color-scheme"]');
      if (meta) meta.content = val === "light" || val === "dark" ? val : "light dark";
    }

    function currentTheme() {
      const t = document.documentElement.dataset.theme;
      return t === "light" || t === "dark" ? t : mqDark.matches ? "dark" : "light";
    }

    function paint() {
      const btn = document.getElementById(buttonId);
      if (!btn) return;
      const dark = currentTheme() === "dark";
      btn.textContent = dark ? "\u2600\uFE0E" : "\u263E";
      const label = dark ? "Vaihda vaaleaan teemaan" : "Vaihda tummaan teemaan";
      btn.setAttribute("aria-label", label);
      btn.title = label;
    }

    const btn = document.getElementById(buttonId);
    if (btn) {
      btn.addEventListener("click", () => {
        const next = currentTheme() === "dark" ? "light" : "dark";
        const osTheme = mqDark.matches ? "dark" : "light";
        try {
          if (next === osTheme) {
            delete document.documentElement.dataset.theme;
            localStorage.removeItem(storageKey);
            syncColorScheme("light dark");
          } else {
            document.documentElement.dataset.theme = next;
            localStorage.setItem(storageKey, next);
            syncColorScheme(next);
          }
        } catch (e) {
          if (next === osTheme) {
            delete document.documentElement.dataset.theme;
            syncColorScheme("light dark");
          } else {
            document.documentElement.dataset.theme = next;
            syncColorScheme(next);
          }
        }
        paint();
      });
    }

    global.addEventListener("storage", (e) => {
      if (e.key !== storageKey) return;
      const v = e.newValue;
      if (v === "light" || v === "dark") {
        document.documentElement.dataset.theme = v;
        syncColorScheme(v);
      } else {
        delete document.documentElement.dataset.theme;
        syncColorScheme("light dark");
      }
      paint();
    });

    mqDark.addEventListener("change", () => {
      try {
        if (!localStorage.getItem(storageKey)) {
          delete document.documentElement.dataset.theme;
          syncColorScheme("light dark");
        }
      } catch (e) {}
      paint();
    });

    paint();
    return { currentTheme, paint };
  }

  function initTabs(opts) {
    const cfg = opts || {};
    const tabs = Array.isArray(cfg.tabs) ? cfg.tabs.slice() : [];
    const storageKey = cfg.storageKey || "";
    const defaultTab = cfg.defaultTab || tabs[0] || "";
    const normalize = typeof cfg.normalize === "function" ? cfg.normalize : (t) => t;
    const onShow = typeof cfg.onShow === "function" ? cfg.onShow : null;

    function resolve(raw) {
      const t = normalize(raw);
      return tabs.includes(t) ? t : defaultTab;
    }

    function showTab(raw) {
      const t = resolve(raw);
      for (const k of tabs) {
        const on = k === t;
        const panel = document.getElementById("tab-" + k);
        if (panel) panel.hidden = !on;
        const btn = document.getElementById("tabbtn-" + k);
        if (btn) {
          btn.setAttribute("aria-selected", String(on));
          btn.tabIndex = on ? 0 : -1;
          if (on && typeof btn.scrollIntoView === "function") {
            btn.scrollIntoView({ block: "nearest", inline: "nearest" });
          }
        }
      }
      if (storageKey) {
        try {
          localStorage.setItem(storageKey, t);
        } catch (e) {}
      }
      if (onShow) onShow(t);
      return t;
    }

    function goTab(raw) {
      const t = resolve(raw);
      if (location.hash.slice(1) === t) showTab(t);
      else location.hash = t;
      global.scrollTo(0, 0);
    }

    function initialTab() {
      const hashTab = normalize(location.hash.slice(1));
      if (tabs.includes(hashTab)) return hashTab;
      if (storageKey) {
        try {
          const saved = normalize(localStorage.getItem(storageKey) || "");
          if (tabs.includes(saved)) return saved;
        } catch (e) {}
      }
      return defaultTab;
    }

    global.addEventListener("hashchange", () => {
      const h = normalize(location.hash.slice(1));
      if (tabs.includes(h)) showTab(h);
    });

    document.querySelectorAll(".tab").forEach((b) => {
      b.addEventListener("click", () => goTab(b.dataset.tab));
      b.addEventListener("keydown", (e) => {
        const i = tabs.indexOf(b.dataset.tab);
        if (i < 0) return;
        let n = null;
        if (e.key === "ArrowRight") n = (i + 1) % tabs.length;
        else if (e.key === "ArrowLeft") n = (i - 1 + tabs.length) % tabs.length;
        else if (e.key === "Home") n = 0;
        else if (e.key === "End") n = tabs.length - 1;
        if (n !== null) {
          e.preventDefault();
          goTab(tabs[n]);
          const nextBtn = document.getElementById("tabbtn-" + tabs[n]);
          if (nextBtn) nextBtn.focus();
        }
      });
    });

    const tb = document.querySelector(".tabs");
    if (tb) {
      const syncHeight = () =>
        document.documentElement.style.setProperty("--tabs-h", tb.offsetHeight + "px");
      syncHeight();
      if (global.ResizeObserver) new ResizeObserver(syncHeight).observe(tb);
      else global.addEventListener("resize", syncHeight);
    }

    return { showTab, goTab, initialTab };
  }

  global.PulseUI = {
    applyStyle,
    safeUrl,
    fmtUpdated,
    initTheme,
    initTabs,
  };
})(window);
