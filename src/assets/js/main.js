(function () {
  "use strict";

  /* ---------------------------------------------------- Copy code buttons */
  function initCopyButtons() {
    document.querySelectorAll(".code-block__copy").forEach(function (btn) {
      btn.addEventListener("click", function () {
        var block = btn.closest(".code-block");
        var code = block && block.querySelector("code");
        if (!code) return;
        var text = code.innerText;
        var label = btn.querySelector(".code-block__copy-label");
        var done = function () {
          btn.classList.add("is-copied");
          if (label) label.textContent = "Copied!";
          setTimeout(function () {
            btn.classList.remove("is-copied");
            if (label) label.textContent = "Copy";
          }, 1800);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(text).then(done).catch(fallback);
        } else {
          fallback();
        }
        function fallback() {
          var ta = document.createElement("textarea");
          ta.value = text;
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.appendChild(ta);
          ta.select();
          try { document.execCommand("copy"); done(); } catch (e) { /* noop */ }
          document.body.removeChild(ta);
        }
      });
    });
  }

  /* --------------------------------------------------------- Mobile nav */
  function initNav() {
    var toggle = document.querySelector(".nav-toggle");
    var nav = document.getElementById("primary-nav");
    if (!toggle || !nav) return;
    toggle.addEventListener("click", function () {
      var open = nav.classList.toggle("is-open");
      toggle.setAttribute("aria-expanded", open ? "true" : "false");
    });
    nav.addEventListener("click", function (e) {
      if (e.target.closest("a")) {
        nav.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
      }
    });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && nav.classList.contains("is-open")) {
        nav.classList.remove("is-open");
        toggle.setAttribute("aria-expanded", "false");
        toggle.focus();
      }
    });
  }

  /* ------------------------------------------ Persist task-list checkboxes */
  function initCheckboxes() {
    var boxes = document.querySelectorAll(".task-list-item-checkbox");
    if (!boxes.length) return;
    var key = "gdm:tasks:" + location.pathname;
    var saved = {};
    try { saved = JSON.parse(localStorage.getItem(key) || "{}"); } catch (e) { saved = {}; }
    boxes.forEach(function (box, i) {
      box.disabled = false;
      if (saved[i] === true) box.checked = true;
      box.addEventListener("change", function () {
        saved[i] = box.checked;
        try { localStorage.setItem(key, JSON.stringify(saved)); } catch (e) { /* noop */ }
      });
    });
  }

  /* ------------------------------------------------- Lazy library loader */
  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement("script");
      s.src = src;
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
  }

  /* ----------------------------------------------------------- Mermaid */
  function initMermaid() {
    if (!document.querySelector(".mermaid")) return;
    loadScript("/assets/vendor/mermaid/mermaid.min.js").then(function () {
      if (!window.mermaid) return;
      window.mermaid.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        fontFamily: "inherit",
        theme: "base",
        themeVariables: {
          primaryColor: "#ecfeff",
          primaryBorderColor: "#0e7490",
          primaryTextColor: "#15323b",
          lineColor: "#0e7490",
          secondaryColor: "#e6f8ee",
          tertiaryColor: "#fff7ed",
          fontSize: "15px"
        }
      });
      window.mermaid.run({ querySelector: ".mermaid" });
    }).catch(function () { /* offline / missing — leave source visible */
      document.querySelectorAll(".mermaid").forEach(function (el) { el.style.visibility = "visible"; });
    });
  }

  /* ------------------------------------------------------------- KaTeX */
  function initKatex() {
    var prose = document.querySelector(".prose") || document.body;
    if (!/\$\$|\\\(|\\\[/.test(prose.textContent || "")) return;
    loadScript("/assets/vendor/katex/katex.min.js")
      .then(function () { return loadScript("/assets/vendor/katex/auto-render.min.js"); })
      .then(function () {
        if (window.renderMathInElement) {
          window.renderMathInElement(prose, {
            delimiters: [
              { left: "$$", right: "$$", display: true },
              { left: "\\[", right: "\\]", display: true },
              { left: "\\(", right: "\\)", display: false }
            ],
            ignoredTags: ["script", "noscript", "style", "textarea", "pre", "code"],
            throwOnError: false
          });
        }
      }).catch(function () { /* noop */ });
  }

  /* ------------------------------------------------- Service worker (PWA) */
  function initServiceWorker() {
    if (!("serviceWorker" in navigator)) return;
    window.addEventListener("load", function () {
      navigator.serviceWorker.register("/sw.js").catch(function () { /* noop */ });
    });
  }

  function init() {
    initCopyButtons();
    initNav();
    initCheckboxes();
    initMermaid();
    initKatex();
    initServiceWorker();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
