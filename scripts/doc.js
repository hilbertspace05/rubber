/*
 * rubber — commands executed inside the document editor.
 *
 * Every function in this file is written so that it can be serialized with
 * Function.prototype.toString() and sent to the editor through
 * Asc.plugin.callCommand() / Editor.RunMacro(). That means:
 *   - no references to variables outside the function body,
 *   - data comes in through the argument or through Asc.scope.arg,
 *   - the globals `Api` and `Asc` belong to the editor.
 *
 * The functions are also exported so they can be unit tested with a mock
 * document (see test/doc.test.js).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.LatexDoc = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  /* ------------------------------------------------------------------ *
   * Helpers shared by the commands (copied inside each command, because *
   * the editor only receives the command source, not this module).     *
   * ------------------------------------------------------------------ */

  /**
   * Collects the text of every paragraph that may contain LaTeX, including
   * paragraphs inside tables and block-level content controls.
   */
  function collect(argument) {
    if (argument === undefined || argument === null) {
      argument = typeof Asc !== "undefined" && Asc && Asc.scope ? Asc.scope.arg : null;
    }
    var options = argument || {};
    var doc = Api.GetDocument();

    // The model counts a list label and a math object as one position, while
    // GetText() can expand them; ask for text without numbering and without
    // math content so offsets line up with paragraph.GetRange().
    function plainText(element) {
      var value = "";
      try {
        value = element.GetText({ Numbering: false, Math: false });
      } catch (e) {
        try {
          value = element.GetText();
        } catch (e2) {
          value = "";
        }
      }
      return typeof value === "string" ? value : "";
    }
    var texts = [];
    var truncated = false;
    var limit = 20000;
    var maxChars = 4000000;
    var totalChars = 0;

    function isCandidate(text) {
      if (!text) {
        return false;
      }
      if (options.dollar !== false && text.indexOf("$") !== -1) {
        return true;
      }
      if (options.doubleDollar !== false && text.indexOf("$$") !== -1) {
        return true;
      }
      if (options.paren !== false && text.indexOf("\\(") !== -1) {
        return true;
      }
      if (options.bracket !== false && text.indexOf("\\[") !== -1) {
        return true;
      }
      if (options.environment !== false && text.indexOf("\\begin{") !== -1) {
        return true;
      }
      return false;
    }

    function walk(container) {
      var count = 0;
      try {
        count = container.GetElementsCount();
      } catch (e) {
        return;
      }
      for (var i = 0; i < count; i += 1) {
        if (texts.length >= limit || totalChars >= maxChars) {
          truncated = true;
          return;
        }
        var element = null;
        try {
          element = container.GetElement(i);
        } catch (e) {
          element = null;
        }
        if (!element) {
          continue;
        }
        var type = "";
        try {
          type = element.GetClassType();
        } catch (e) {
          type = "";
        }
        if (type === "paragraph") {
          var text = plainText(element);
          if (!text) {
            continue;
          }
          totalChars += text.length;
          if (isCandidate(text)) {
            texts.push(text);
          }
        } else if (type === "table") {
          var cells = [];
          try {
            cells = element.GetAllCells();
          } catch (e) {
            cells = [];
          }
          for (var c = 0; c < cells.length; c += 1) {
            try {
              walk(cells[c].GetContent());
            } catch (e) {
              /* ignore a broken cell */
            }
          }
        } else if (type === "blockLvlSdt") {
          try {
            walk(element.GetContent());
          } catch (e) {
            /* ignore a broken content control */
          }
        }
      }
    }

    walk(doc);
    return { texts: texts, truncated: truncated, totalChars: totalChars };
  }

  /**
   * Replaces LaTeX spans with native equations.
   *
   * Accepts either an array of plan entries:
   *   [{ text, items: [{ raw, sources, display }] }]
   * or a single paragraph entry:
   *   { paragraphId, text, items }
   *
   * Entries with a paragraphId are resolved with Api.GetByInternalId, which
   * is the fast path used by the automatic plugin. Text entries are matched
   * against paragraphs with exactly the same text, so a document edited in
   * between is never modified by mistake.
   */
  function convert(argument) {
    if (argument === undefined || argument === null) {
      argument = typeof Asc !== "undefined" && Asc && Asc.scope ? Asc.scope.arg : null;
    }
    var plan = argument;
    if (plan && !Array.isArray(plan) && plan.paragraphId) {
      plan = [plan];
    }
    plan = plan || [];
    var doc = Api.GetDocument();
    var stats = { converted: 0, failed: [], paragraphs: 0, skipped: 0 };

    // Keep text offsets aligned with paragraph.GetRange(): the model counts a
    // list label / math object as a single position.
    function plainText(element) {
      var value = "";
      try {
        value = element.GetText({ Numbering: false, Math: false });
      } catch (e) {
        try {
          value = element.GetText();
        } catch (e2) {
          value = "";
        }
      }
      return typeof value === "string" ? value : "";
    }
    var pending = [];
    var byId = [];

    try {
      doc.CreateNewHistoryPoint();
    } catch (e) {
      /* not critical */
    }

    for (var p = 0; p < plan.length; p += 1) {
      var entry = plan[p];
      if (!entry || !entry.items) {
        continue;
      }
      if (typeof entry.text !== "string" && !entry.paragraphId) {
        continue;
      }
      var items = [];
      for (var q = 0; q < entry.items.length; q += 1) {
        var item = entry.items[q];
        if (!item || !item.raw) {
          continue;
        }
        var sources = [];
        if (item.sources && item.sources.length) {
          for (var s = 0; s < item.sources.length; s += 1) {
            if (item.sources[s]) {
              sources.push(String(item.sources[s]));
            }
          }
        } else if (item.latex) {
          sources.push(String(item.latex));
        }
        if (!sources.length) {
          continue;
        }
        items.push({
          raw: String(item.raw),
          start: typeof item.start === "number" ? item.start : -1,
          sources: sources,
          display: !!item.display
        });
      }
      if (!items.length) {
        continue;
      }
      var prepared = {
        text: typeof entry.text === "string" ? entry.text : "",
        paragraphId: entry.paragraphId ? String(entry.paragraphId) : "",
        items: items,
        used: false
      };
      if (prepared.paragraphId) {
        byId.push(prepared);
      } else {
        pending.push(prepared);
      }
    }

    function takeEntry(text) {
      for (var i = 0; i < pending.length; i += 1) {
        if (pending[i] && !pending[i].used && pending[i].text === text) {
          pending[i].used = true;
          return pending[i];
        }
      }
      return null;
    }

    function search(paragraph, raw) {
      try {
        return paragraph.Search(raw, true) || [];
      } catch (e) {
        return [];
      }
    }

    function tryRange(paragraph, position, raw) {
      if (position < 0) {
        return null;
      }
      var range = null;
      try {
        range = paragraph.GetRange(position, position + raw.length);
      } catch (e) {
        range = null;
      }
      if (!range) {
        return null;
      }
      var inside = null;
      try {
        inside = typeof range.GetText === "function" ? String(range.GetText()) : null;
      } catch (e) {
        inside = null;
      }
      if (inside !== null && inside !== raw) {
        return null;
      }
      return range;
    }

    function selectByPosition(paragraph, start, raw) {
      var text = plainText(paragraph);
      if (start < 0 || typeof paragraph.GetRange !== "function") {
        return false;
      }
      var range = null;
      if (text.slice(start, start + raw.length) === raw) {
        range = tryRange(paragraph, start, raw);
      }
      // Some documents (list labels, fields) make GetRange() count a few
      // positions that GetText() hides. Calibrate around the expected offset.
      for (var delta = 1; !range && delta <= 8; delta += 1) {
        range = tryRange(paragraph, start - delta, raw) || tryRange(paragraph, start + delta, raw);
      }
      if (!range) {
        return false;
      }
      try {
        range.Select();
        return true;
      } catch (e) {
        return false;
      }
    }

    /**
     * Converts one occurrence. Ranges are built from the paragraph text and
     * the character offset (right to left), because Search() answers with
     * stale marks once the paragraph has been edited: using them deletes the
     * text *before* the formula and leaves the raw "$...$" behind.
     */
    function convertAt(paragraph, item) {
      var raw = String(item.raw || "");
      if (!raw) {
        return false;
      }
      var selected = selectByPosition(paragraph, item.start, raw);
      if (!selected) {
        // Fallback for editors without GetRange or stale offsets: use the
        // last occurrence, which is the closest one to the untouched text.
        var ranges = search(paragraph, raw);
        if (!ranges.length) {
          return false;
        }
        try {
          ranges[ranges.length - 1].Select();
          selected = true;
        } catch (e) {
          selected = false;
        }
      }
      if (!selected) {
        stats.failed.push(raw);
        return false;
      }

      var inserted = false;
      for (var s = 0; s < item.sources.length && !inserted; s += 1) {
        try {
          inserted = !!doc.AddMathEquation(item.sources[s], "latex");
        } catch (e) {
          inserted = false;
        }
        if (!inserted) {
          var retry = search(paragraph, raw);
          if (!retry.length) {
            break;
          }
          try {
            retry[retry.length - 1].Select();
          } catch (e) {
            /* ignore */
          }
        }
      }

      if (!inserted) {
        stats.failed.push(raw);
        return false;
      }
      stats.converted += 1;
      return true;
    }

    /**
     * Returns a fresh wrapper for the paragraph. Editing a paragraph replaces
     * its internal content, so the old wrapper answers Search() with stale
     * positions; converting a second formula with it eats the text before the
     * formula and leaves the raw "$...$" behind.
     */
    function refresh(paragraph) {
      var id = "";
      try {
        id = paragraph.GetInternalId ? String(paragraph.GetInternalId()) : "";
      } catch (e) {
        id = "";
      }
      if (!id || typeof Api.GetByInternalId !== "function") {
        return paragraph;
      }
      var fresh = null;
      try {
        fresh = Api.GetByInternalId(id);
      } catch (e) {
        fresh = null;
      }
      var type = "";
      try {
        type = fresh ? fresh.GetClassType() : "";
      } catch (e) {
        type = "";
      }
      return fresh && type === "paragraph" ? fresh : paragraph;
    }

    function prepare(paragraph, entry) {
      // Right to left: an edit only shifts the text after it, so the spans
      // still to be converted keep their positions. Longest raw first at the
      // same position ("$$x$$" must not be split by "$x$").
      entry.items.sort(function (a, b) {
        var aStart = typeof a.start === "number" ? a.start : -1;
        var bStart = typeof b.start === "number" ? b.start : -1;
        if (aStart !== bStart) {
          return bStart - aStart;
        }
        return b.raw.length - a.raw.length;
      });

      var current = plainText(paragraph);
      if (typeof current === "string") {
        var trimmed = current.trim();
        for (var d = 0; d < entry.items.length; d += 1) {
          if (entry.items[d].display && entry.items[d].raw.trim() === trimmed) {
            try {
              paragraph.SetJc("center");
            } catch (e) {
              /* optional */
            }
            break;
          }
        }
      }

      for (var k = 0; k < entry.items.length; k += 1) {
        convertAt(refresh(paragraph), entry.items[k]);
      }
      stats.paragraphs += 1;
    }

    // Fast path: paragraphs identified by their internal id.
    for (var b = 0; b < byId.length; b += 1) {
      var target = null;
      try {
        target =
          typeof Api.GetByInternalId === "function"
            ? Api.GetByInternalId(byId[b].paragraphId)
            : null;
      } catch (e) {
        target = null;
      }
      var targetType = "";
      try {
        targetType = target ? target.GetClassType() : "";
      } catch (e) {
        targetType = "";
      }
      if (target && targetType === "paragraph") {
        byId[b].used = true;
        prepare(target, byId[b]);
      } else if (byId[b].text) {
        // The id is gone (undo, reload, collaborative edit): match by text.
        pending.push(byId[b]);
        byId[b] = null;
      }
    }

    function walk(container) {
      var count = 0;
      try {
        count = container.GetElementsCount();
      } catch (e) {
        return;
      }
      for (var i = 0; i < count; i += 1) {
        var element = null;
        try {
          element = container.GetElement(i);
        } catch (e) {
          element = null;
        }
        if (!element) {
          continue;
        }
        var type = "";
        try {
          type = element.GetClassType();
        } catch (e) {
          type = "";
        }
        if (type === "paragraph") {
          var text = plainText(element);
          if (!text) {
            continue;
          }
          var matched = takeEntry(text);
          if (matched) {
            prepare(element, matched);
          }
        } else if (type === "table") {
          var cells = [];
          try {
            cells = element.GetAllCells();
          } catch (e) {
            cells = [];
          }
          for (var c = 0; c < cells.length; c += 1) {
            try {
              walk(cells[c].GetContent());
            } catch (e) {
              /* ignore */
            }
          }
        } else if (type === "blockLvlSdt") {
          try {
            walk(element.GetContent());
          } catch (e) {
            /* ignore */
          }
        }
      }
    }

    walk(doc);

    for (var r = 0; r < pending.length; r += 1) {
      if (pending[r] && !pending[r].used) {
        stats.skipped += 1;
      }
    }
    for (var b2 = 0; b2 < byId.length; b2 += 1) {
      if (byId[b2] && !byId[b2].used) {
        stats.skipped += 1;
      }
    }
    return stats;
  }

  /**
   * Applies a "LaTeX source" look (monospace, colour, highlight) to the
   * LaTeX spans, keeping the text untouched.
   *
   * plan = { settings: {...}, paragraphs: [{ text, raws: [...] }] }
   */
  function style(argument) {
    if (argument === undefined || argument === null) {
      argument = typeof Asc !== "undefined" && Asc && Asc.scope ? Asc.scope.arg : null;
    }
    var plan = argument || {};
    var settings = plan.settings || {};
    var entries = plan.paragraphs || [];
    var doc = Api.GetDocument();
    var stats = { styled: 0, paragraphs: 0, skipped: 0, paragraphsSkipped: 0 };
    var pending = [];

    for (var i = 0; i < entries.length; i += 1) {
      var entry = entries[i];
      if (!entry || typeof entry.text !== "string" || !entry.raws || !entry.raws.length) {
        continue;
      }
      var raws = [];
      for (var j = 0; j < entry.raws.length; j += 1) {
        if (entry.raws[j]) {
          raws.push(String(entry.raws[j]));
        }
      }
      if (raws.length) {
        pending.push({ text: entry.text, raws: raws, used: false });
      }
    }

    function takeEntry(text) {
      for (var k = 0; k < pending.length; k += 1) {
        if (!pending[k].used && pending[k].text === text) {
          pending[k].used = true;
          return pending[k];
        }
      }
      return null;
    }

    var color = settings.color || "";
    if (color && typeof Api.HexColor === "function") {
      try {
        color = Api.HexColor(color);
      } catch (e) {
        /* keep the string, older builds accept hexadecimal colours */
      }
    }

    try {
      doc.CreateNewHistoryPoint();
    } catch (e) {
      /* not critical */
    }

    function decorate(range) {
      try {
        if (settings.font) {
          range.SetFontFamily(settings.font);
        }
        if (settings.size) {
          range.SetFontSize(settings.size);
        }
        if (color) {
          range.SetColor(color);
        }
        if (settings.highlight) {
          range.SetHighlight(settings.highlight);
        }
      } catch (e) {
        return false;
      }
      return true;
    }

    function walk(container) {
      var count = 0;
      try {
        count = container.GetElementsCount();
      } catch (e) {
        return;
      }
      for (var n = 0; n < count; n += 1) {
        var element = null;
        try {
          element = container.GetElement(n);
        } catch (e) {
          element = null;
        }
        if (!element) {
          continue;
        }
        var type = "";
        try {
          type = element.GetClassType();
        } catch (e) {
          type = "";
        }
        if (type === "paragraph") {
          var text = "";
          try {
            text = element.GetText();
          } catch (e) {
            text = "";
          }
          if (typeof text !== "string") {
            continue;
          }
          var match = takeEntry(text);
          if (!match) {
            continue;
          }
          stats.paragraphs += 1;
          for (var r = 0; r < match.raws.length; r += 1) {
            var ranges = [];
            try {
              ranges = element.Search(match.raws[r], true) || [];
            } catch (e) {
              ranges = [];
            }
            for (var x = 0; x < ranges.length; x += 1) {
              if (decorate(ranges[x])) {
                stats.styled += 1;
              }
            }
          }
        } else if (type === "table") {
          var cells = [];
          try {
            cells = element.GetAllCells();
          } catch (e) {
            cells = [];
          }
          for (var c = 0; c < cells.length; c += 1) {
            try {
              walk(cells[c].GetContent());
            } catch (e) {
              /* ignore */
            }
          }
        } else if (type === "blockLvlSdt") {
          try {
            walk(element.GetContent());
          } catch (e) {
            /* ignore */
          }
        }
      }
    }

    walk(doc);
    for (var s = 0; s < pending.length; s += 1) {
      if (!pending[s].used) {
        stats.paragraphsSkipped += 1;
      }
    }
    return stats;
  }

  /**
   * Inserts one equation at the cursor position.
   */
  function insert(argument) {
    if (argument === undefined || argument === null) {
      argument = typeof Asc !== "undefined" && Asc && Asc.scope ? Asc.scope.arg : null;
    }
    var options = argument || {};
    var latex = String(options.latex || "").trim();
    if (!latex) {
      return { ok: false, reason: "empty" };
    }
    var doc = Api.GetDocument();

    if (options.display) {
      // A display equation gets its own, centred paragraph when the API
      // allows it (CreateMath / InsertContent). Otherwise we fall back to
      // an inline equation at the cursor.
      try {
        if (typeof Api.CreateMath === "function" && typeof Api.CreateParagraph === "function") {
          var paragraph = Api.CreateParagraph();
          try {
            paragraph.SetJc("center");
          } catch (e) {
            /* not critical */
          }
          var math = Api.CreateMath(latex, "latex");
          if (math && paragraph.AddElement(math)) {
            if (doc.InsertContent([paragraph])) {
              return { ok: true, latex: latex, mode: "display" };
            }
          }
        }
      } catch (e) {
        /* fall back below */
      }
    }

    if (options.display) {
      // Without CreateMath the equation is added to the current paragraph;
      // centre it when that paragraph is empty.
      try {
        var current = doc.GetCurrentParagraph();
        if (current && !String(current.GetText() || "").trim()) {
          current.SetJc("center");
        }
      } catch (e) {
        /* centring is a nice-to-have */
      }
    }

    var ok = false;
    try {
      ok = !!doc.AddMathEquation(latex, "latex");
    } catch (e) {
      ok = false;
    }
    return { ok: ok, latex: latex, mode: "inline" };
  }

  /**
   * Returns the selected text (used to pre-fill the editor).
   */
  function readSelection() {
    var text = "";
    try {
      var doc = Api.GetDocument();
      var range = doc.GetRangeBySelect();
      if (range) {
        text = range.GetText();
      }
    } catch (e) {
      text = "";
    }
    return { text: text || "" };
  }

  /**
   * Converts the selected text into an equation, stripping $, $$, \( \)
   * and \[ \] when present.
   */
  function convertSelection() {
    var doc = Api.GetDocument();
    var range = null;
    try {
      range = doc.GetRangeBySelect();
    } catch (e) {
      range = null;
    }
    if (!range) {
      return { ok: false, reason: "no-selection" };
    }
    var text = "";
    try {
      text = String(range.GetText() || "");
    } catch (e) {
      text = "";
    }
    text = text.trim();
    if (!text) {
      return { ok: false, reason: "no-selection" };
    }

    var latex = text;
    var match = text.match(/^\$\$([\s\S]+)\$\$$/) || text.match(/^\$([\s\S]+)\$$/);
    if (!match) {
      match = text.match(/^\\\[([\s\S]+)\\\]$/) || text.match(/^\\\(([\s\S]+)\\\)$/);
    }
    if (match) {
      latex = match[1].trim();
    }

    var ok = false;
    try {
      ok = !!doc.AddMathEquation(latex, "latex");
    } catch (e) {
      ok = false;
    }
    return { ok: ok, latex: latex };
  }

  return {
    collect: collect,
    convert: convert,
    style: style,
    insert: insert,
    readSelection: readSelection,
    convertSelection: convertSelection
  };
});
