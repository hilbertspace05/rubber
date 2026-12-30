/*
 * rubber — automatic mode (system plugin).
 *
 * Runs invisible inside the document editor and converts LaTeX notation into
 * native equations:
 *
 *   - when the document is ready (formulas already in the file),
 *   - when the text of a paragraph changes (typing, pasting, undo, ...),
 *
 * No panel, no activation: the ONLYOFFICE system plugin is started by the
 * editor itself (see config.json, "type": "system").
 */
(function (window) {
  "use strict";

  var Asc = window.Asc;
  var Latex = window.LatexParser;
  var Doc = window.LatexDoc;

  if (!Asc || !Asc.plugin || !Latex || !Doc) {
    return;
  }

  var OPTIONS = {
    dollar: true,
    doubleDollar: true,
    paren: true,
    bracket: true,
    environment: true
  };

  var PARAGRAPH_DEBOUNCE = 450; // ms after the last text change
  var FULL_DEBOUNCE = 1200; // ms for the cursor-change fallback
  var RETRY_DELAY = 300; // while another command is running
  var COOLDOWN = 1500; // ignore our own edits
  var BATCH_SIZE = 3; // more changed paragraphs -> full scan

  var state = {
    ready: false,
    busy: false,
    readyHandled: false,
    cooldownUntil: 0,
    fullTimer: null,
    flushTimer: null,
    pending: Object.create(null),
    ignore: Object.create(null),
    hasParagraphEvent: false
  };

  var DEBUG = false;
  try {
    DEBUG =
      window.localStorage.getItem("rubber.debug") === "1" ||
      window.LATEX_STUDIO_DEBUG === true;
  } catch (e) {
    DEBUG = window.LATEX_STUDIO_DEBUG === true;
  }

  function log() {
    if (!DEBUG) {
      return;
    }
    try {
      console.log.apply(console, ["[rubber]"].concat([].slice.call(arguments)));
    } catch (e) {
      /* ignore */
    }
  }

  /* ---------------------------------------------------------------- */
  /* talk to the editor                                               */
  /* ---------------------------------------------------------------- */

  function call(fn, arg) {
    return new Promise(function (resolve) {
      var settled = false;
      var timer = window.setTimeout(function () {
        finish(null);
      }, 90000);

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
            result.then(finish, function () {
              finish(null);
            });
          } else {
            finish(result);
          }
          return;
        }
        if (!Asc.scope) {
          Asc.scope = {};
        }
        Asc.scope.arg = arg;
        Asc.plugin.callCommand(fn, false, true, finish);
      } catch (error) {
        log("command failed", error);
        finish(null);
      }
    });
  }

  /* ---------------------------------------------------------------- */
  /* planning                                                         */
  /* ---------------------------------------------------------------- */

  function itemsFor(text) {
    var items = [];
    var seen = Object.create(null);
    Latex.find(text, OPTIONS).forEach(function (match) {
      if (seen[match.raw]) {
        return;
      }
      seen[match.raw] = true;
      items.push({
        raw: match.raw,
        sources: Latex.candidateSources(match),
        display: match.mode === "display"
      });
    });
    return items;
  }

  function buildPlan(texts) {
    var plan = [];
    texts.forEach(function (text) {
      var items = itemsFor(text);
      if (items.length) {
        plan.push({ text: text, items: items });
      }
    });
    return plan;
  }

  function looksInteresting(text) {
    if (!text) {
      return false;
    }
    return (
      text.indexOf("$") !== -1 ||
      text.indexOf("\\(") !== -1 ||
      text.indexOf("\\[") !== -1 ||
      text.indexOf("\\begin{") !== -1
    );
  }

  /* ---------------------------------------------------------------- */
  /* full document conversion                                         */
  /* ---------------------------------------------------------------- */

  async function convertAll(reason) {
    if (state.busy || Date.now() < state.cooldownUntil) {
      return;
    }
    state.busy = true;
    try {
      var collected = await call(Doc.collect, OPTIONS);
      if (!collected || collected.__error || !collected.texts || !collected.texts.length) {
        return;
      }
      var plan = buildPlan(collected.texts);
      if (!plan.length) {
        return;
      }
      log("converting document (" + reason + ")", plan.length, "paragraph(s)");
      var stats = await call(Doc.convert, plan);
      if (stats && stats.converted) {
        state.cooldownUntil = Date.now() + COOLDOWN;
        log(
          "done:",
          stats.converted,
          "converted,",
          (stats.failed && stats.failed.length) || 0,
          "failed"
        );
      }
    } catch (error) {
      log("conversion error", error);
    } finally {
      state.busy = false;
    }
  }

  function scheduleFull(delay, reason) {
    window.clearTimeout(state.fullTimer);
    state.fullTimer = window.setTimeout(function () {
      state.fullTimer = null;
      convertAll(reason);
    }, delay);
  }

  /* ---------------------------------------------------------------- */
  /* paragraph conversion (the common path while typing)              */
  /* ---------------------------------------------------------------- */

  function queueParagraph(paragraphId, text) {
    if (!paragraphId || !looksInteresting(text)) {
      return;
    }
    if (state.ignore[paragraphId] === text) {
      return;
    }
    state.pending[paragraphId] = { text: text, at: Date.now() };
    if (state.flushTimer) {
      window.clearTimeout(state.flushTimer);
    }
    state.flushTimer = window.setTimeout(flush, PARAGRAPH_DEBOUNCE);
  }

  async function flush() {
    state.flushTimer = null;

    if (state.busy) {
      state.flushTimer = window.setTimeout(flush, RETRY_DELAY);
      return;
    }
    if (Date.now() < state.cooldownUntil) {
      state.flushTimer = window.setTimeout(flush, RETRY_DELAY);
      return;
    }

    var ids = Object.keys(state.pending);
    if (!ids.length) {
      return;
    }

    if (ids.length > BATCH_SIZE) {
      // A paste or a multi-paragraph change: one scan is cheaper.
      state.pending = Object.create(null);
      await convertAll("batch");
      return;
    }

    var id = ids[0];
    var entry = state.pending[id];
    delete state.pending[id];

    var items = itemsFor(entry.text);
    if (!items.length) {
      if (Object.keys(state.pending).length) {
        state.flushTimer = window.setTimeout(flush, 60);
      }
      return;
    }

    state.busy = true;
    try {
      log("converting paragraph", id, items.length, "formula(s)");
      var stats = await call(Doc.convert, {
        paragraphId: id,
        text: entry.text,
        items: items
      });
      if (stats && stats.converted) {
        state.ignore[id] = entry.text;
        state.cooldownUntil = Date.now() + COOLDOWN;
      }
    } catch (error) {
      log("paragraph conversion error", error);
    } finally {
      state.busy = false;
    }

    if (Object.keys(state.pending).length) {
      state.flushTimer = window.setTimeout(flush, 80);
    }
  }

  /* ---------------------------------------------------------------- */
  /* events                                                           */
  /* ---------------------------------------------------------------- */

  function onReady() {
    if (state.readyHandled) {
      return;
    }
    state.readyHandled = true;
    state.ready = true;
    log("document ready");
    scheduleFull(400, "ready");
  }

  function onParagraphText(data) {
    if (!data) {
      return;
    }
    // Accept both { paragraphId, text } and the older nested shapes.
    var id = data.paragraphId || data.id || (data.paragraph && data.paragraph.id);
    var text = typeof data.text === "string" ? data.text : "";
    if (id && text) {
      queueParagraph(String(id), text);
    } else if (!id) {
      // Unknown paragraph, fall back to a scan.
      scheduleFull(FULL_DEBOUNCE, "text");
    }
  }

  function onCursorMoved() {
    if (state.hasParagraphEvent) {
      return;
    }
    scheduleFull(FULL_DEBOUNCE, "cursor");
  }

  function attach(id, handler) {
    try {
      if (typeof Asc.plugin.attachEditorEvent === "function") {
        Asc.plugin.attachEditorEvent(id, handler);
        return true;
      }
    } catch (e) {
      log("attachEditorEvent failed for", id, e);
    }
    return false;
  }

  function init() {
    Asc.plugin.init = function () {
      // onDocumentContentReady is declared in config.json, so the SDK calls
      // the legacy handler below. The attached one is belt and braces.
      attach("onDocumentContentReady", onReady);
      Asc.plugin.event_onDocumentContentReady = onReady;

      state.hasParagraphEvent = attach("onParagraphText", onParagraphText);
      if (!state.hasParagraphEvent) {
        attach("onTargetPositionChanged", onCursorMoved);
      }

      // Safety net: if no ready event arrives, try anyway.
      window.setTimeout(function () {
        if (!state.readyHandled) {
          onReady();
        }
      }, 2500);

      log("started", state.hasParagraphEvent ? "(paragraph events)" : "(cursor fallback)");
    };

    Asc.plugin.button = function () {};
    Asc.plugin.onDestroy = function () {
      window.clearTimeout(state.fullTimer);
      window.clearTimeout(state.flushTimer);
      try {
        if (typeof Asc.plugin.detachEditorEvent === "function") {
          Asc.plugin.detachEditorEvent("onParagraphText");
          Asc.plugin.detachEditorEvent("onTargetPositionChanged");
          Asc.plugin.detachEditorEvent("onDocumentContentReady");
        }
      } catch (e) {
        /* ignore */
      }
    };
  }

  init();

  // Exposed for the test harness only.
  window.__rubberAuto = {
    state: state,
    convertAll: convertAll,
    queueParagraph: queueParagraph
  };
})(window);
