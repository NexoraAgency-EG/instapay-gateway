(function () {
  var script = document.currentScript;
  if (!script) return;
  var id = script.getAttribute("data-button") || "";
  if (!/^btn_[a-f0-9]+$/.test(id)) {
    console.error("InstaPay button: data-button is missing or invalid");
    return;
  }
  var link = document.createElement("a");
  link.href = new URL("/buy/" + id, script.src).href;
  link.textContent = script.getAttribute("data-label") || "ادفع بـ InstaPay";
  link.style.cssText =
    "display:inline-block;box-sizing:border-box;padding:13px 28px;border-radius:999px;" +
    "background:#1656d6;color:#fff;font:700 16px/1.4 system-ui,sans-serif;text-decoration:none";
  script.parentNode.insertBefore(link, script);
})();
