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

  const isoDay = (v) => (/^\d{4}-\d{2}-\d{2}/.test(String(v || "")) ? String(v).slice(0, 10) : "");
  const fiDayToIso = (v) => {
    const m = /^(\d{1,2})\.(\d{1,2})\.(\d{4})$/.exec(String(v || "").trim());
    return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : "";
  };

  // Tuorein rivi kortille: uusin päivä, tasatilanteessa listan viimeisin merkintä jos lastWins
  function setLatest(appId, label, rows, dayOf, titleOf, lastWins) {
    let best = null;
    for (const row of rows) {
      const day = dayOf(row);
      if (day && titleOf(row) && (!best || day > best.day || (lastWins && day === best.day))) best = { day, title: titleOf(row) };
    }
    if (!best) {
      setText(`latest-${appId}`, "Tietoja ei saatu ladattua");
      return;
    }
    const [, m, d] = best.day.split("-").map(Number);
    setText(`latest-date-${appId}`, `${label} ${d}.${m}.`);
    setText(`latest-${appId}`, best.title);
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
      fetchJson("/safetypulse-data/data/incidents.json"),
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
      setText("fig1-legalpulse", String(active));
      setText("fig2-legalpulse", String(logRows.length));
    }
    setLatest("legalpulse", "Uusin muutos", (lpReg && lpReg.changelog) || [], (r) => fiDayToIso(r.havaittu), (r) => r.saados, true);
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
    if (spStatus && typeof spStatus.incidentCount === "number") setText("fig1-safetypulse", String(spStatus.incidentCount));
    if (spStatus && typeof spStatus.indicatorCount === "number") setText("fig2-safetypulse", String(spStatus.indicatorCount));
    const spInc = val(5);
    setLatest("safetypulse", "Uusin onnettomuus", (spInc && spInc.items) || [], (r) => isoDay(r.date), (r) => r.title, false);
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
      setText("fig1-secpulse", String(evs.length));
      setText("fig2-secpulse", String(wks.length));
    }
    setLatest("secpulse", "Uusin tapahtuma", (secData && secData.events) || [], (r) => isoDay(r.date), (r) => r.title, true);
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
