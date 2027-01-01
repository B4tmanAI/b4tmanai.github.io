try {
  const t = localStorage.getItem("tk-theme");
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (t === "light" || t === "dark") {
    document.documentElement.dataset.theme = t;
    if (meta) meta.content = t;
  } else if (meta) {
    meta.content = "light dark";
  }
} catch (e) {}
