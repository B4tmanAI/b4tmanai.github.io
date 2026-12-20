try {
  const t = localStorage.getItem("tk-theme");
  if (t === "light" || t === "dark") {
    document.documentElement.dataset.theme = t;
  }
} catch (e) {}
