(function () {
  "use strict";

  const REFRESH_MS = 10 * 60 * 1000;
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
    const lpParts = [];
    if (lpReg) {
      const regRows = Array.isArray(lpReg.register) ? lpReg.register : [];
      const active = regRows.filter((r) => String(r.voimassaolo || "").toLowerCase() !== "kumottu").length;
      const logRows = Array.isArray(lpReg.changelog) ? lpReg.changelog : [];
      lpParts.push(`${active} säädöstä`, `${logRows.length} muutosta`);
    }
    const lpIso = (lpRuns && lpRuns.runs && lpRuns.runs[0] && lpRuns.runs[0].run) || (lpReg && lpReg.generatedAt);
    const lpTime = fmtDateTime(lpIso);
    if (lpTime) {
      lpParts.push(fmtShort(lpTime.date));
      latestTimestamps.push(lpTime.date);
    }
    if (lpParts.length) setText("meta-legalpulse", lpParts.join(" · "));

    // SafetyPulse
    const spStatus = val(2);
    const spParts = [];
    if (spStatus && Array.isArray(spStatus.years) && spStatus.years.length >= 2) {
      spParts.push(`ERA CSI ${spStatus.years[0]}–${spStatus.years[spStatus.years.length - 1]}`);
    }
    if (spStatus && typeof spStatus.incidentCount === "number") {
      spParts.push(`${spStatus.incidentCount} onnettomuutta`);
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
      spParts.push(fmtShort(spCandidates[0].date));
      latestTimestamps.push(spCandidates[0].date);
    }
    if (spParts.length) setText("meta-safetypulse", spParts.join(" · "));

    // SecPulse
    const secData = val(3);
    const secRuns = val(4);
    const secParts = [];
    if (secData) {
      const evs = Array.isArray(secData.events) ? secData.events : [];
      const wks = Array.isArray(secData.weeks) ? secData.weeks : [];
      secParts.push(`${evs.length} tapahtumaa`, `${wks.length} viikkoa`);
    }
    const secIso =
      (secRuns && secRuns.runs && secRuns.runs[0] && secRuns.runs[0].run) ||
      (secData && secData.meta && secData.meta.status && secData.meta.status.lastUpdated);
    const secTime = fmtDateTime(secIso);
    if (secTime) {
      secParts.push(fmtShort(secTime.date));
      latestTimestamps.push(secTime.date);
    }
    if (secParts.length) setText("meta-secpulse", secParts.join(" · "));

    // Yläkulman yksi päivitystieto
    const dot = $("dot");
    const chip = $("status");
    if (latestTimestamps.length > 0) {
      latestTimestamps.sort((a, b) => b.getTime() - a.getTime());
      const newest = fmtDateTime(latestTimestamps[0].toISOString());
      if (newest) {
        setText("statusText", `Päivitetty ${newest.short}`);
        if (chip) chip.title = `Viimeisin julkinen päivitys: ${newest.day}`;
      }
      if (dot) {
        dot.classList.remove("warn");
        dot.classList.add("live");
      }
    } else {
      setText("statusText", "Valitse palvelu");
    }
  }

  initTheme();
  loadLiveSummaries();
  setInterval(loadLiveSummaries, REFRESH_MS);
})();
