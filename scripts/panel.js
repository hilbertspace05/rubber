/*
 * rubber — panel logic.
 */
(function (window, document) {
  "use strict";

  var Latex = window.LatexParser;
  var Doc = window.LatexDoc;
  var i18n = window.LatexI18N;
  var t = i18n.t;

  var STORAGE_KEY = "rubber.settings";
  var SAMPLE = "\\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}";
  var STYLE_DEFAULTS = {
    font: "Courier New",
    size: "12",
    color: "#1F4378",
    highlight: "lightGray"
  };
  var HIGHLIGHT_CSS = {
    none: "transparent",
    lightGray: "#e7e7e7",
    yellow: "#fff3a8",
    cyan: "#c8f1f1",
    green: "#d5f5d5",
    magenta: "#f6d1f6"
  };

  var state = {
    tab: "insert",
    mode: "inline",
    scan: null,
    excluded: Object.create(null),
    busy: 0,
    inputTimer: null
  };

  var els = {};

  /* ---------------------------------------------------------------- */
  /* helpers                                                          */
  /* ---------------------------------------------------------------- */

  function $(selector) {
    return document.querySelector(selector);
  }

  function $all(selector) {
    return Array.prototype.slice.call(document.querySelectorAll(selector));
  }

  function truncate(value, max) {
    var text = String(value || "").replace(/\s+/g, " ").trim();
    return text.length > max ? text.slice(0, max - 1) + "…" : text;
  }

  function unwrapSource(value) {
    var text = String(value || "").trim();
    if (!text) {
      return "";
    }
    var matches = Latex.find(text);
    if (matches.length === 1 && matches[0].start === 0 && matches[0].end === text.length) {
      return matches[0].latex;
    }
    return text;
  }

  function setStatus(text, kind) {
    if (!els.status) {
      return;
    }
    els.status.textContent = text;
    els.status.dataset.kind = kind || "info";
  }

  function setBusy(on) {
    state.busy = Math.max(0, state.busy + (on ? 1 : -1));
    var busy = state.busy > 0;
    document.body.classList.toggle("is-busy", busy);
    if (els.status) {
      if (busy) {
        els.status.dataset.kind = "busy";
      } else if (els.status.dataset.kind === "busy") {
        els.status.dataset.kind = "info";
      }
    }
    $all(".btn").forEach(function (button) {
      button.disabled = busy;
    });
    document.body.setAttribute("aria-busy", busy ? "true" : "false");
  }

  function runCommand(fn, arg) {
    return new Promise(function (resolve) {
      var settled = false;
      var timer = window.setTimeout(function () {
        finish({ __error: t("error.timeout") });
      }, 120000);

      function finish(value) {
        if (settled) {
          return;
        }
        settled = true;
        window.clearTimeout(timer);
        resolve(value);
      }

      try {
        if (window.Editor && typeof window.Editor.RunMacro === "function") {
          var result = window.Editor.RunMacro(fn, arg);
          if (result && typeof result.then === "function") {
            result.then(finish, function (error) {
              finish({ __error: error && error.message ? error.message : String(error) });
            });
          } else {
            finish(result);
          }
          return;
        }
        var Asc = window.Asc;
        if (!Asc || !Asc.plugin || typeof Asc.plugin.callCommand !== "function") {
          finish({ __error: t("error.sdk") });
          return;
        }
        if (!Asc.scope) {
          Asc.scope = {};
        }
        Asc.scope.arg = arg;
        Asc.plugin.callCommand(fn, false, true, finish);
      } catch (error) {
        finish({ __error: error && error.message ? error.message : String(error) });
      }
    });
  }

  function renderMath(latex, target, display) {
    target.textContent = "";
    target.classList.remove("is-error");
    try {
      window.katex.render(latex, target, {
        displayMode: !!display,
        throwOnError: true,
        strict: false,
        trust: false,
        output: "html"
      });
      return true;
    } catch (error) {
      target.classList.add("is-error");
      var code = document.createElement("code");
      code.textContent = latex;
      target.appendChild(code);
      return false;
    }
  }

  /* ---------------------------------------------------------------- */
  /* i18n                                                             */
  /* ---------------------------------------------------------------- */

  function applyI18n() {
    document.documentElement.lang = i18n.lang;
    $all("[data-i18n]").forEach(function (element) {
      element.textContent = t(element.getAttribute("data-i18n"));
    });
    $all("[data-i18n-html]").forEach(function (element) {
      element.innerHTML = t(element.getAttribute("data-i18n-html"));
    });
    $all("[data-i18n-placeholder]").forEach(function (element) {
      element.placeholder = t(element.getAttribute("data-i18n-placeholder"));
    });
    $all("[data-i18n-aria-label]").forEach(function (element) {
      element.setAttribute("aria-label", t(element.getAttribute("data-i18n-aria-label")));
    });
    refreshDynamicText();
  }

  function refreshDynamicText() {
    if (state.scan) {
      renderScan(state.scan);
    } else if (state.tab === "document") {
      showEmpty("prompt");
    }
    updateStyleSample();
    updatePreview();
  }

  /* ---------------------------------------------------------------- */
  /* theme                                                            */
  /* ---------------------------------------------------------------- */

  function parseColor(value) {
    var color = String(value || "").trim();
    var hex = color.replace("#", "");
    if (/^[0-9a-f]{3}$/i.test(hex)) {
      hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
    }
    if (/^[0-9a-f]{6}$/i.test(hex)) {
      return {
        r: parseInt(hex.slice(0, 2), 16),
        g: parseInt(hex.slice(2, 4), 16),
        b: parseInt(hex.slice(4, 6), 16)
      };
    }
    var rgb = color.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
    if (rgb) {
      return { r: Number(rgb[1]), g: Number(rgb[2]), b: Number(rgb[3]) };
    }
    return null;
  }

  function isDark(color) {
    var rgb = parseColor(color);
    if (!rgb) {
      return false;
    }
    return (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255 < 0.5;
  }

  function applyTheme(theme) {
    if (!theme) {
      return;
    }
    var background = theme["background-normal"];
    var toolbar = theme["background-toolbar"];
    var accent = theme["button-primary-background"];
    var vars = {
      "--bg": toolbar || background,
      "--card": background,
      "--fg": theme["text-normal"],
      "--muted": theme["text-secondary"],
      "--border": theme["border-regular-control"] || theme["border-divider"],
      "--accent": accent
    };
    Object.keys(vars).forEach(function (name) {
      if (vars[name]) {
        document.body.style.setProperty(name, vars[name]);
      }
    });
    var rgb = parseColor(accent);
    if (rgb) {
      document.body.style.setProperty(
        "--accent-soft",
        "rgba(" + rgb.r + ", " + rgb.g + ", " + rgb.b + ", 0.12)"
      );
    }
    var dark = theme.type === "dark" || isDark(background) || isDark(toolbar);
    document.body.classList.toggle("is-dark", !!dark);
  }

  /* ---------------------------------------------------------------- */
  /* preview                                                          */
  /* ---------------------------------------------------------------- */

  function updatePreview() {
    if (!els.preview) {
      return;
    }
    var latex = unwrapSource(els.input.value);
    if (!latex) {
      els.preview.textContent = "";
      var placeholder = document.createElement("span");
      placeholder.className = "preview-placeholder";
      placeholder.textContent = t("insert.previewEmpty");
      els.preview.appendChild(placeholder);
      els.previewState.textContent = "KaTeX";
      els.previewState.classList.remove("is-err");
      return;
    }
    var ok = renderMath(latex, els.preview, state.mode === "display");
    els.previewState.textContent = ok ? t("insert.previewOk") : t("insert.previewError");
    els.previewState.classList.toggle("is-err", !ok);
  }

  /* ---------------------------------------------------------------- */
  /* tabs                                                             */
  /* ---------------------------------------------------------------- */

  function switchTab(name) {
    state.tab = name;
    $all(".tab").forEach(function (tab) {
      var active = tab.getAttribute("data-tab") === name;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", active ? "true" : "false");
    });
    $all(".panel").forEach(function (panel) {
      panel.classList.toggle("is-active", panel.id === "panel-" + name);
    });
    if (name === "document") {
      if (state.scan) {
        renderScan(state.scan);
      } else {
        showEmpty("prompt");
      }
    }
    if (name === "style") {
      updateStyleSample();
    }
    if (name === "insert") {
      updatePreview();
    }
  }

  /* ---------------------------------------------------------------- */
  /* insert                                                           */
  /* ---------------------------------------------------------------- */

  async function insertEquation() {
    if (state.busy) {
      return;
    }
    var latex = unwrapSource(els.input.value);
    if (!latex) {
      setStatus(t("insert.empty"), "warn");
      els.input.focus();
      return;
    }
    setBusy(true);
    try {
      var res = await runCommand(Doc.insert, { latex: latex, display: state.mode === "display" });
      if (res && res.ok) {
        setStatus(t("insert.ok"), "ok");
      } else if (res && res.__error) {
        setStatus(t("error.command") + " " + res.__error, "err");
      } else {
        setStatus(t("insert.fail"), "err");
      }
    } finally {
      setBusy(false);
    }
  }

  async function useSelection() {
    if (state.busy) {
      return;
    }
    setBusy(true);
    try {
      var res = await runCommand(Doc.readSelection);
      if (!res || res.__error) {
        setStatus(t("error.command"), "err");
        return;
      }
      if (!res.text || !res.text.trim()) {
        setStatus(t("insert.noSelection"), "warn");
        return;
      }
      els.input.value = unwrapSource(res.text);
      switchTab("insert");
      updatePreview();
      els.input.focus();
      setStatus(t("insert.selectionLoaded"), "ok");
    } finally {
      setBusy(false);
    }
  }

  /* ---------------------------------------------------------------- */
  /* document scanning                                                */
  /* ---------------------------------------------------------------- */

  function readOptions() {
    return {
      dollar: els.optDollar.checked,
      doubleDollar: els.optDouble.checked,
      paren: els.optParen.checked,
      bracket: els.optParen.checked,
      environment: els.optEnv.checked
    };
  }

  function analyzeTexts(texts, options, truncated) {
    var scan = {
      options: options,
      texts: texts,
      truncated: !!truncated,
      results: [],
      byKey: Object.create(null),
      total: 0,
      paragraphs: 0
    };
    texts.forEach(function (text) {
      var matches = Latex.find(text, options);
      if (matches.length) {
        scan.paragraphs += 1;
      }
      matches.forEach(function (match) {
        scan.total += 1;
        var item = scan.byKey[match.raw];
        if (!item) {
          item = scan.byKey[match.raw] = {
            key: match.raw,
            raw: match.raw,
            latex: match.latex,
            previewLatex: match.previewLatex || match.latex,
            mode: match.mode,
            kind: match.kind,
            environment: match.environment,
            count: 0
          };
          scan.results.push(item);
        }
        item.count += 1;
      });
    });
    return scan;
  }

  async function collectScan() {
    var options = readOptions();
    var res = await runCommand(Doc.collect, options);
    if (!res || res.__error) {
      throw new Error(res && res.__error ? res.__error : t("error.command"));
    }
    return analyzeTexts(res.texts || [], options, res.truncated);
  }

  function showEmpty(kind) {
    if (!els.resultsEmpty) {
      return;
    }
    els.resultsEmpty.hidden = false;
    els.scanSummary.hidden = true;
    els.checkHint.hidden = true;
    els.results.textContent = "";
    if (kind === "prompt") {
      els.resultsEmptyTitle.textContent = t("doc.analyzePrompt");
    } else {
      els.resultsEmptyTitle.textContent = t("doc.nothing");
    }
    els.resultsEmptyText.textContent = t("doc.nothingHint");
  }

  function renderScan(scan) {
    state.scan = scan;
    els.results.textContent = "";
    if (!scan.total) {
      showEmpty("empty");
      return;
    }

    els.resultsEmpty.hidden = true;
    els.scanSummary.hidden = false;
    els.scanSummary.textContent = t("doc.summary", {
      count: scan.total,
      paragraphs: scan.paragraphs
    });
    if (scan.truncated) {
      var warn = document.createElement("span");
      warn.className = "warn";
      warn.textContent = " · " + t("doc.truncated");
      els.scanSummary.appendChild(warn);
    }
    els.checkHint.hidden = false;

    scan.results.forEach(function (item) {
      var row = document.createElement("div");
      row.className = "result" + (state.excluded[item.key] ? " is-off" : "");

      var checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = !state.excluded[item.key];
      checkbox.setAttribute("aria-label", truncate(item.raw, 60));
      checkbox.addEventListener("change", function () {
        if (checkbox.checked) {
          delete state.excluded[item.key];
        } else {
          state.excluded[item.key] = true;
        }
        row.classList.toggle("is-off", !checkbox.checked);
      });

      var body = document.createElement("div");
      body.className = "result-body";

      var preview = document.createElement("div");
      preview.className = "result-preview";
      renderMath(item.previewLatex, preview, item.mode === "display");

      var code = document.createElement("div");
      code.className = "result-code";
      code.textContent = truncate(item.raw, 120);
      code.title = item.raw;

      var meta = document.createElement("div");
      meta.className = "result-meta";
      var tag = document.createElement("span");
      tag.className = "tag";
      tag.textContent = item.mode === "display" ? t("doc.tagDisplay") : t("doc.tagInline");
      meta.appendChild(tag);
      if (item.count > 1) {
        var count = document.createElement("span");
        count.className = "count";
        count.textContent = "×" + item.count;
        meta.appendChild(count);
      }

      body.appendChild(preview);
      body.appendChild(code);
      body.appendChild(meta);
      row.appendChild(checkbox);
      row.appendChild(body);
      els.results.appendChild(row);
    });
  }

  function buildPlan(scan) {
    var plan = [];
    scan.texts.forEach(function (text) {
      var items = [];
      var seen = Object.create(null);
      Latex.find(text, scan.options).forEach(function (match) {
        if (state.excluded[match.raw] || seen[match.raw]) {
          return;
        }
        seen[match.raw] = true;
        items.push({
          raw: match.raw,
          sources: Latex.candidateSources(match),
          display: match.mode === "display"
        });
      });
      if (items.length) {
        plan.push({ text: text, items: items });
      }
    });
    return plan;
  }

  async function analyze() {
    if (state.busy) {
      return;
    }
    setBusy(true);
    setStatus(t("doc.analyzing"), "busy");
    try {
      var scan = await collectScan();
      renderScan(scan);
      if (scan.total) {
        setStatus(t("doc.analyzed", { count: scan.total }), "ok");
      } else {
        setStatus(t("doc.nothing"), "warn");
      }
    } catch (error) {
      setStatus(t("error.command") + " " + error.message, "err");
    } finally {
      setBusy(false);
    }
  }

  async function convertAll() {
    if (state.busy) {
      return;
    }
    setBusy(true);
    try {
      setStatus(t("doc.analyzing"), "busy");
      var scan = await collectScan();
      renderScan(scan);
      if (!scan.total) {
        setStatus(t("doc.nothing"), "warn");
        return;
      }
      var plan = buildPlan(scan);
      if (!plan.length) {
        setStatus(t("doc.nothingSelected"), "warn");
        return;
      }
      setStatus(t("doc.converting"), "busy");
      var res = await runCommand(Doc.convert, plan);
      if (!res || res.__error) {
        throw new Error(res && res.__error ? res.__error : t("error.command"));
      }
      var parts = [];
      if (res.converted) {
        parts.push(t("doc.converted", { count: res.converted }));
      } else {
        parts.push(t("doc.nothingConverted"));
      }
      if (res.failed && res.failed.length) {
        parts.push(t("doc.failed", { count: res.failed.length }));
      }
      setStatus(parts.join(" "), res.converted ? (res.failed && res.failed.length ? "warn" : "ok") : "warn");

      var fresh = await collectScan();
      renderScan(fresh);
      if (!fresh.total) {
        els.resultsEmptyTitle.textContent = t("doc.allConverted");
        els.resultsEmptyText.textContent = t("doc.allConvertedHint");
      }
    } catch (error) {
      setStatus(t("error.command") + " " + error.message, "err");
    } finally {
      setBusy(false);
    }
  }

  async function convertSelection() {
    if (state.busy) {
      return;
    }
    setBusy(true);
    try {
      var res = await runCommand(Doc.convertSelection);
      if (res && res.ok) {
        setStatus(t("doc.selectedOk"), "ok");
      } else if (res && res.reason === "no-selection") {
        setStatus(t("doc.selectionWarn"), "warn");
      } else if (res && res.__error) {
        setStatus(t("error.command") + " " + res.__error, "err");
      } else {
        setStatus(t("doc.selectionWarn"), "warn");
      }
    } finally {
      setBusy(false);
    }
  }

  /* ---------------------------------------------------------------- */
  /* style                                                            */
  /* ---------------------------------------------------------------- */

  function readStyleSettings() {
    return {
      font: els.styleFont.value,
      size: els.styleSize.value ? parseFloat(els.styleSize.value) : 0,
      color: els.styleColor.value,
      highlight: els.styleHighlight.value
    };
  }

  function updateStyleSample() {
    if (!els.styleSampleCode) {
      return;
    }
    var settings = readStyleSettings();
    els.styleSampleCode.textContent = "$\\int_0^1 x^2\\,dx = \\frac{1}{3}$";
    els.styleSampleCode.style.fontFamily = settings.font
      ? '"' + settings.font + '", "Courier New", monospace'
      : "";
    els.styleSampleCode.style.fontSize = settings.size ? settings.size + "pt" : "";
    els.styleSampleCode.style.color = settings.color || "";
    els.styleSampleCode.style.backgroundColor = HIGHLIGHT_CSS[settings.highlight] || "transparent";
  }

  function saveSettings() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(readStyleSettings()));
    } catch (e) {
      /* storage may be blocked inside the editor */
    }
  }

  function restoreSettings() {
    var saved = null;
    try {
      saved = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "null");
    } catch (e) {
      saved = null;
    }
    var settings = saved || STYLE_DEFAULTS;
    if (settings.font) {
      els.styleFont.value = settings.font;
    }
    if (settings.size === 0 || settings.size === "" || settings.size === "0") {
      els.styleSize.value = "";
    } else if (els.styleSize.querySelector('option[value="' + settings.size + '"]')) {
      els.styleSize.value = String(settings.size);
    }
    if (/^#[0-9a-f]{6}$/i.test(settings.color || "")) {
      els.styleColor.value = settings.color;
    }
    if (settings.highlight) {
      els.styleHighlight.value = settings.highlight;
    }
  }

  async function styleDocument() {
    if (state.busy) {
      return;
    }
    setBusy(true);
    try {
      var scan = await collectScan();
      var paragraphs = [];
      scan.texts.forEach(function (text) {
        var raws = [];
        Latex.find(text, scan.options).forEach(function (match) {
          if (!state.excluded[match.raw] && raws.indexOf(match.raw) === -1) {
            raws.push(match.raw);
          }
        });
        if (raws.length) {
          paragraphs.push({ text: text, raws: raws });
        }
      });
      if (!paragraphs.length) {
        setStatus(scan.total ? t("doc.nothingSelected") : t("doc.nothing"), "warn");
        return;
      }
      var res = await runCommand(Doc.style, {
        settings: readStyleSettings(),
        paragraphs: paragraphs
      });
      if (!res || res.__error) {
        throw new Error(res && res.__error ? res.__error : t("error.command"));
      }
      setStatus(t("style.applied", { count: res.styled }), res.styled ? "ok" : "warn");
    } catch (error) {
      setStatus(t("error.command") + " " + error.message, "err");
    } finally {
      setBusy(false);
    }
  }

  /* ---------------------------------------------------------------- */
  /* wiring                                                           */
  /* ---------------------------------------------------------------- */

  function cacheElements() {
    els.status = $("#status");
    els.input = $("#latexInput");
    els.preview = $("#preview");
    els.previewState = $("#previewState");
    els.modeSwitch = $("#modeSwitch");
    els.samples = $("#samples");
    els.optDollar = $("#optDollar");
    els.optDouble = $("#optDouble");
    els.optParen = $("#optParen");
    els.optEnv = $("#optEnv");
    els.results = $("#results");
    els.resultsEmpty = $("#resultsEmpty");
    els.resultsEmptyTitle = $("#resultsEmptyTitle");
    els.resultsEmptyText = $("#resultsEmptyText");
    els.scanSummary = $("#scanSummary");
    els.checkHint = $("#checkHint");
    els.styleFont = $("#styleFont");
    els.styleSize = $("#styleSize");
    els.styleColor = $("#styleColor");
    els.styleHighlight = $("#styleHighlight");
    els.styleSampleCode = $("#styleSampleCode");
  }

  function bindEvents() {
    $all(".tab").forEach(function (tab) {
      tab.addEventListener("click", function () {
        switchTab(tab.getAttribute("data-tab"));
      });
    });

    els.input.addEventListener("input", function () {
      window.clearTimeout(state.inputTimer);
      state.inputTimer = window.setTimeout(updatePreview, 120);
    });
    els.input.addEventListener("keydown", function (event) {
      if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
        event.preventDefault();
        insertEquation();
      }
    });

    els.modeSwitch.addEventListener("click", function (event) {
      var button = event.target.closest("button[data-mode]");
      if (!button) {
        return;
      }
      state.mode = button.getAttribute("data-mode");
      $all("#modeSwitch button").forEach(function (item) {
        item.classList.toggle("is-active", item === button);
      });
      updatePreview();
    });

    els.samples.addEventListener("click", function (event) {
      var chip = event.target.closest(".chip");
      if (!chip) {
        return;
      }
      els.input.value = chip.getAttribute("data-latex");
      updatePreview();
      els.input.focus();
    });

    $("#btnInsert").addEventListener("click", insertEquation);
    $("#btnFromSelection").addEventListener("click", useSelection);
    $("#btnClear").addEventListener("click", function () {
      els.input.value = "";
      updatePreview();
      els.input.focus();
    });

    [els.optDollar, els.optDouble, els.optParen, els.optEnv].forEach(function (checkbox) {
      checkbox.addEventListener("change", function () {
        state.scan = null;
        showEmpty("prompt");
      });
    });

    $("#btnAnalyze").addEventListener("click", analyze);
    $("#btnConvert").addEventListener("click", convertAll);
    $("#btnConvertSelection").addEventListener("click", convertSelection);
    $("#btnStyle").addEventListener("click", styleDocument);

    [els.styleFont, els.styleSize, els.styleColor, els.styleHighlight].forEach(function (control) {
      control.addEventListener("change", function () {
        saveSettings();
        updateStyleSample();
      });
      control.addEventListener("input", updateStyleSample);
    });
  }

  function onInit() {
    var plugin = window.Asc.plugin;
    if (plugin.theme) {
      applyTheme(plugin.theme);
    }
    setStatus(t("status.ready"), "info");
    updatePreview();
    updateStyleSample();
  }

  function boot() {
    cacheElements();
    i18n.detect();
    els.input.value = SAMPLE;
    applyI18n();
    restoreSettings();
    bindEvents();
    showEmpty("prompt");
    updatePreview();
    updateStyleSample();
    switchTab("insert");

    if (!window.Asc || !window.Asc.plugin) {
      document.body.classList.add("is-offline");
      setStatus(t("status.offline"), "err");
      return;
    }

    var plugin = window.Asc.plugin;
    plugin.init = onInit;
    plugin.button = function () {};
    plugin.onTranslate = function () {
      i18n.detect();
      applyI18n();
    };
    plugin.onThemeChanged = function (theme) {
      if (typeof plugin.onThemeChangedBase === "function") {
        try {
          plugin.onThemeChangedBase(theme);
        } catch (e) {
          /* ignore */
        }
      }
      applyTheme(theme);
    };
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})(window, document);
