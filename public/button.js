/**
 * InstaPay Open Gateway payment button.
 *   <script src="https://YOUR-GATEWAY/button.js" data-button="btn_..." async></script>
 * Optional: data-label="..." to change the text.
 */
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
    "display:inline-block;box-sizing:border-box;padding:12px 24px;border-radius:12px;" +
    "background:#5b2d82;color:#fff;font:700 15px/1.4 system-ui,sans-serif;text-decoration:none";
  script.parentNode.insertBefore(link, script);
})();
