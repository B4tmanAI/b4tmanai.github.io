(function () {
  "use strict";

  const REFRESH_MS = 10 * 60 * 1000;
  const TAB_KEY = "pulse-portal-tab";
  const mqDark = window.matchMedia("(prefers-color-scheme: dark)");
  const $ = (id) => document.getElementById(id);

  function fmtShort(d) {
    return `${d.getDate()}.${d.getMonth() + 1}.`;
  }

  function fmtDateTime(iso) {
    if (!iso) return null;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return null;
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return {
      date: d,
      short: `${fmtShort(d)} klo ${hh}.${mm}`,
      day: `${d.getDate()}.${d.getMonth() + 1}.${d.getFullYear()}`,
    };
  }

  function setText(id, value) {
    const el = $(id);
    if (el) el.textContent = value;
  }

  /* ---- Teema (jaettu tk-theme-avain) ---- */
  function currentTheme() {
    const t = document.documentElement.dataset.theme;
    return t === "light" || t === "dark" ? t : mqDark.matches ? "dark" : "light";
  }

  function paintThemeBtn() {
    const btn = $("themeBtn");
    if (!btn) return;
    const dark = currentTheme() === "dark";
    btn.textContent = dark ? "\u2600\uFE0E" : "\u263E";
    btn.setAttribute("aria-label", dark ? "Vaihda vaaleaan teemaan" : "Vaihda tummaan teemaan");
    btn.title = dark ? "Vaihda vaaleaan teemaan" : "Vaihda tummaan teemaan";
  }

  function initTheme() {
    paintThemeBtn();
    const btn = $("themeBtn");
    if (btn) {
      btn.addEventListener("click", () => {
        const next = currentTheme() === "dark" ? "light" : "dark";
        const osTheme = mqDark.matches ? "dark" : "light";
        try {
          if (next === osTheme) {
            delete document.documentElement.dataset.theme;
            localStorage.removeItem("tk-theme");
          } else {
            document.documentElement.dataset.theme = next;
            localStorage.setItem("tk-theme", next);
          }
        } catch (e) {}
        paintThemeBtn();
      });
    }
    mqDark.addEventListener("change", () => {
      try {
        if (!localStorage.getItem("tk-theme")) {
          delete document.documentElement.dataset.theme;
        }
      } catch (e) {}
      paintThemeBtn();
    });
  }

  /* ---- Välilehdet & näppäinnavigaatio ---- */
  function initTabs() {
    const tabs = Array.from(document.querySelectorAll('.tabs [role="tab"]'));
    const cards = Array.from(document.querySelectorAll(".app-card"));
    const tabBar = document.querySelector(".tabs");

    if (tabBar && typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(() => {
        document.documentElement.style.setProperty("--tabs-h", `${tabBar.offsetHeight}px`);
      });
      ro.observe(tabBar);
    }

    function activate(name, focus) {
      const valid = tabs.some((t) => t.dataset.tab === name) ? name : "kaikki";
      tabs.forEach((t) => {
        const on = t.dataset.tab === valid;
        t.setAttribute("aria-selected", on ? "true" : "false");
        t.tabIndex = on ? 0 : -1;
        if (on && focus) t.focus();
      });
      cards.forEach((c) => {
        c.hidden = valid !== "kaikki" && c.dataset.group !== valid;
      });
      try {
        localStorage.setItem(TAB_KEY, valid);
      } catch (e) {}
    }

    tabs.forEach((t, idx) => {
      t.addEventListener("click", () => activate(t.dataset.tab, false));
      t.addEventListener("keydown", (e) => {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          activate(tabs[(idx + 1) % tabs.length].dataset.tab, true);
        } else if (e.key === "ArrowLeft") {
          e.preventDefault();
          activate(tabs[(idx - 1 + tabs.length) % tabs.length].dataset.tab, true);
        }
      });
    });

    let saved = "kaikki";
    try {
      saved = localStorage.getItem(TAB_KEY) || "kaikki";
    } catch (e) {}
    activate(saved, false);
  }

  /* ---- Elävien tilannekuvien haku samasta originista ---- */
  async function fetchJson(url) {
    const res = await fetch(url, { cache: "no-cache" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  async function loadLiveSummaries() {
    const latestTimestamps = [];
    const results = await Promise.allSettled([
      fetchJson("/legalpulse-data/register.json"),
      fetchJson("/legalpulse-data/runs.json"),
      fetchJson("/safetypulse-data/data/status.json"),
      fetchJson("/secpulse-data/data.json"),
      fetchJson("/secpulse-data/runs.json"),
    ]);

    const val = (i) => (results[i].status === "fulfilled" ? results[i].value : null);

    // LegalPulse
    const lpReg = val(0);
    const lpRuns = val(1);
    if (lpReg) {
      const regRows = Array.isArray(lpReg.register) ? lpReg.register : [];
      const active = regRows.filter((r) => String(r.voimassaolo || "").toLowerCase() !== "kumottu").length;
      const logRows = Array.isArray(lpReg.changelog) ? lpReg.changelog : [];
      setText("lp-reg", String(active));
      setText("lp-log", String(logRows.length));
    }
    const lpIso = (lpRuns && lpRuns.runs && lpRuns.runs[0] && lpRuns.runs[0].run) || (lpReg && lpReg.generatedAt);
    const lpTime = fmtDateTime(lpIso);
    if (lpTime) {
      setText("lp-upd", fmtShort(lpTime.date));
      latestTimestamps.push(lpTime.date);
    }

    // SafetyPulse (status.json sisältää vuodet, onnettomuusmäärän ja aikaleimat)
    const spStatus = val(2);
    if (spStatus && Array.isArray(spStatus.years) && spStatus.years.length >= 2) {
      setText("sp-years", `${spStatus.years[0]}–${spStatus.years[spStatus.years.length - 1]}`);
    }
    if (spStatus && typeof spStatus.incidentCount === "number") {
      setText("sp-inc", String(spStatus.incidentCount));
    }
    const spCandidates = [
      spStatus && spStatus.incidentsUpdatedAt,
      spStatus && spStatus.checkedAt,
      spStatus && spStatus.updatedAt,
    ]
      .map(fmtDateTime)
      .filter(Boolean)
      .sort((a, b) => b.date.getTime() - a.date.getTime());
    if (spCandidates.length > 0) {
      setText("sp-upd", fmtShort(spCandidates[0].date));
      latestTimestamps.push(spCandidates[0].date);
    }

    // SecPulse
    const secData = val(3);
    const secRuns = val(4);
    if (secData) {
      const evs = Array.isArray(secData.events) ? secData.events : [];
      const wks = Array.isArray(secData.weeks) ? secData.weeks : [];
      setText("sec-ev", String(evs.length));
      setText("sec-wk", String(wks.length));
    }
    const secIso =
      (secRuns && secRuns.runs && secRuns.runs[0] && secRuns.runs[0].run) ||
      (secData && secData.meta && secData.meta.status && secData.meta.status.lastUpdated);
    const secTime = fmtDateTime(secIso);
    if (secTime) {
      setText("sec-upd", fmtShort(secTime.date));
      latestTimestamps.push(secTime.date);
    }

    // Päivitä yläkulman yksi päivitystieto
    const dot = $("dot");
    const chip = $("status");
    if (latestTimestamps.length > 0) {
      latestTimestamps.sort((a, b) => b.getTime() - a.getTime());
      const newest = fmtDateTime(latestTimestamps[0].toISOString());
      if (newest) {
        setText("statusText", `Päivitetty ${newest.short}`);
        if (chip) chip.title = `Viimeisin julkinen päivitys: ${newest.day} (${latestTimestamps.length}/3 palvelua haettu)`;
      }
      if (dot) {
        dot.classList.remove("warn");
        dot.classList.add("live");
      }
    } else {
      setText("statusText", "Julkiset seurantapalvelut");
      if (chip) chip.title = "Tilastot latautuvat julkisesta GitHub Pages -sivustosta.";
    }
  }

  initTheme();
  initTabs();
  loadLiveSummaries();
  setInterval(loadLiveSummaries, REFRESH_MS);
})();
