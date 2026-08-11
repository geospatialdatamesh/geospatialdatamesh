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

  /* --------------------------------------------------------- Theme toggle */
  /* The resolved theme is already on <html> from the inline no-flash script in
     <head>; this only handles the user flipping it and remembering the choice. */
  function initTheme() {
    var btn = document.querySelector("[data-theme-toggle]");
    if (!btn) return;
    var root = document.documentElement;

    function label() {
      var dark = root.getAttribute("data-theme") === "dark";
      btn.setAttribute("aria-label", dark ? "Switch to light theme" : "Switch to dark theme");
    }
    label();

    btn.addEventListener("click", function () {
      var next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      label();
      try { localStorage.setItem("theme", next); } catch (e) { /* noop */ }
    });

    // Follow the OS while the visitor has not made an explicit choice.
    var mq = window.matchMedia("(prefers-color-scheme: dark)");
    var onChange = function (e) {
      var stored = null;
      try { stored = localStorage.getItem("theme"); } catch (err) { /* noop */ }
      if (stored === "light" || stored === "dark") return;
      root.setAttribute("data-theme", e.matches ? "dark" : "light");
      label();
    };
    if (mq.addEventListener) mq.addEventListener("change", onChange);
    else if (mq.addListener) mq.addListener(onChange);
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
    initTheme();
    initCheckboxes();
    initKatex();
    initServiceWorker();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
