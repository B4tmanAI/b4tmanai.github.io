(function () {
  "use strict";

  const REFRESH_MS = 10 * 60 * 1000;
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

  async function fetchJson(url) {
    const res = await fetch(url, { cache: "no-cache" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  }

  async function loadLatestUpdate() {
    const results = await Promise.allSettled([
      fetchJson("/legalpulse-data/runs.json"),
      fetchJson("/safetypulse-data/data/status.json"),
      fetchJson("/secpulse-data/runs.json"),
      fetchJson("/trainpulse-data/data/status.json"),
    ]);

    const val = (i) => (results[i].status === "fulfilled" ? results[i].value : null);

    const lpRuns = val(0);
    const spStatus = val(1);
    const secRuns = val(2);
    const tpStatus = val(3);

    const newest = newestOf([
      lpRuns && lpRuns.generatedAt,
      lpRuns && lpRuns.runs && lpRuns.runs[0] && lpRuns.runs[0].run,
      spStatus && spStatus.updatedAt,
      spStatus && spStatus.incidentsUpdatedAt,
      spStatus && spStatus.checkedAt,
      secRuns && secRuns.generatedAt,
      secRuns && secRuns.runs && secRuns.runs[0] && secRuns.runs[0].run,
      tpStatus && tpStatus.updatedAt,
      tpStatus && tpStatus.checkedAt,
    ]);

    const dot = $("dot");
    const chip = $("status");
    if (newest) {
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

  window.PulseUI.initTheme();
  loadLatestUpdate();
  setInterval(loadLatestUpdate, REFRESH_MS);
})();
