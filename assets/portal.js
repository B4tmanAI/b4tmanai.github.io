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

  function newestOf(candidates) {
    const parsed = candidates.map(fmtDateTime).filter(Boolean);
    parsed.sort((a, b) => b.date.getTime() - a.date.getTime());
    return parsed[0] || null;
  }

  function setText(id, value) {
    const el = $(id);
    if (el) el.textContent = value;
  }

  function setCardUpdated(appId, stamp) {
    const dot = $(`dot-${appId}`);
    if (stamp) {
      setText(`upd-${appId}`, `Päivitetty ${stamp.short}`);
      if (dot) {
        dot.classList.remove("warn");
        dot.classList.add("live");
      }
    } else {
      setText(`upd-${appId}`, "—");
    }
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

    // LegalPulse: sama laskenta kuin legalpulse-sivun ylälaidassa
    // max(register.generatedAt, runs.generatedAt, runs[0].run)
    const lpReg = val(0);
    const lpRuns = val(1);
    if (lpReg) {
      const regRows = Array.isArray(lpReg.register) ? lpReg.register : [];
      const active = regRows.filter((r) => {
        const st = String(r.voimassaolo || "").trim().toLowerCase();
        return st !== "kumottu" && st !== "päättynyt";
      }).length;
      const logRows = Array.isArray(lpReg.changelog) ? lpReg.changelog : [];
      setText("meta-legalpulse", `${active} säädöstä · ${logRows.length} muutosta`);
    }
    const lpTime = newestOf([
      lpReg && lpReg.generatedAt,
      lpRuns && lpRuns.generatedAt,
      lpRuns && lpRuns.runs && lpRuns.runs[0] && lpRuns.runs[0].run,
    ]);
    setCardUpdated("legalpulse", lpTime);
    if (lpTime) latestTimestamps.push(lpTime);

    // SafetyPulse: sama laskenta kuin safetypulse-sivun ylälaidassa
    // max(updatedAt, incidentsUpdatedAt, checkedAt)
    const spStatus = val(2);
    const spParts = [];
    if (spStatus && Array.isArray(spStatus.years) && spStatus.years.length >= 2) {
      spParts.push(`ERA CSI ${spStatus.years[0]}–${spStatus.years[spStatus.years.length - 1]}`);
    }
    if (spStatus && typeof spStatus.incidentCount === "number") {
      spParts.push(`${spStatus.incidentCount} onnettomuutta`);
    }
    if (spParts.length) setText("meta-safetypulse", spParts.join(" · "));
    const spTime = newestOf([
      spStatus && spStatus.updatedAt,
      spStatus && spStatus.incidentsUpdatedAt,
      spStatus && spStatus.checkedAt,
    ]);
    setCardUpdated("safetypulse", spTime);
    if (spTime) latestTimestamps.push(spTime);

    // SecPulse: sama laskenta kuin secpulse-sivun ylälaidassa
    // data.meta.status.lastUpdated (varalla runs[0].run)
    const secData = val(3);
    const secRuns = val(4);
    if (secData) {
      const evs = Array.isArray(secData.events) ? secData.events : [];
      const wks = Array.isArray(secData.weeks) ? secData.weeks : [];
      setText("meta-secpulse", `${evs.length} tapahtumaa · ${wks.length} viikkokatsausta`);
    }
    const secPrimary = fmtDateTime(secData && secData.meta && secData.meta.status && secData.meta.status.lastUpdated);
    const secTime = secPrimary || fmtDateTime(secRuns && secRuns.runs && secRuns.runs[0] && secRuns.runs[0].run);
    setCardUpdated("secpulse", secTime);
    if (secTime) latestTimestamps.push(secTime);

    // Yläkulman yksi päivitystieto (tuorein kolmesta palvelusta)
    const dot = $("dot");
    const chip = $("status");
    if (latestTimestamps.length > 0) {
      latestTimestamps.sort((a, b) => b.date.getTime() - a.date.getTime());
      const newest = latestTimestamps[0];
      setText("statusText", `Päivitetty ${newest.short}`);
      if (chip) chip.title = `Viimeisin päivitys: ${newest.day}`;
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
