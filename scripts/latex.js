/*
 * rubber — LaTeX detection for text documents.
 *
 * Finds LaTeX formulas written in plain text using the usual delimiters:
 *   $...$            inline
 *   $$...$$          display
 *   \(...\)          inline
 *   \[...\]          display
 *   \begin{env}...\end{env}  (equation, align, gather, ...)
 *
 * The parser is intentionally dependency free so it can run both in the
 * plugin panel and in Node.js (see test/latex.test.js).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.LatexParser = factory();
  }
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var ENVIRONMENT_RE = /^\\begin\{([A-Za-z]+\*?)\}/;

  // Environments whose body is a single formula.
  var SINGLE_BODY_ENVS = {
    equation: true,
    "equation*": true,
    displaymath: true,
    math: true
  };

  // Environments that may contain alignment tabs / line breaks.
  var BLOCK_ENVS = {
    align: true,
    "align*": true,
    aligned: true,
    gathered: true,
    gather: true,
    "gather*": true,
    multline: true,
    "multline*": true,
    split: true,
    eqnarray: true,
    "eqnarray*": true
  };

  var LETTER = (function () {
    try {
      return new RegExp("\\p{L}", "u");
    } catch (e) {
      return /[A-Za-z\u00c0-\u024f\u0370-\u03ff]/;
    }
  })();

  // Characters that make a single-$ span look like math instead of money.
  var MATH_HINT = /[\\^_{}=<>|+\-*/()[\]!]/;

  var DEFAULTS = {
    dollar: true, // $...$
    doubleDollar: true, // $$...$$
    paren: true, // \(...\)
    bracket: true, // \[...\]
    environment: true, // \begin{equation}...\end{equation}
    maxLength: 5000
  };

  function normalize(options) {
    var opts = {};
    var key;
    for (key in DEFAULTS) {
      if (Object.prototype.hasOwnProperty.call(DEFAULTS, key)) {
        opts[key] = DEFAULTS[key];
      }
    }
    if (options) {
      for (key in options) {
        if (Object.prototype.hasOwnProperty.call(options, key) && options[key] !== undefined) {
          opts[key] = options[key];
        }
      }
    }
    return opts;
  }

  function isEscaped(text, index) {
    var backslashes = 0;
    var i = index - 1;
    while (i >= 0 && text.charAt(i) === "\\") {
      backslashes += 1;
      i -= 1;
    }
    return backslashes % 2 === 1;
  }

  function indexOfUnescaped(text, needle, from) {
    var index = text.indexOf(needle, from);
    while (index !== -1) {
      if (!isEscaped(text, index)) {
        return index;
      }
      index = text.indexOf(needle, index + 1);
    }
    return -1;
  }

  function makeMatch(text, start, end, latex, mode, kind, extra) {
    var match = {
      start: start,
      end: end,
      raw: text.slice(start, end),
      latex: latex,
      mode: mode,
      kind: kind
    };
    if (extra) {
      Object.keys(extra).forEach(function (name) {
        match[name] = extra[name];
      });
    }
    return match;
  }

  function matchDouble(text, start, opts) {
    var close = indexOfUnescaped(text, "$$", start + 2);
    if (close === -1) {
      return null;
    }
    var inner = text.slice(start + 2, close);
    if (!inner.trim() || inner.length > opts.maxLength) {
      return null;
    }
    return makeMatch(text, start, close + 2, inner.trim(), "display", "double");
  }

  function matchSingle(text, start, opts) {
    var first = text.charAt(start + 1);
    if (!first || first === "$" || /\s/.test(first)) {
      return null;
    }
    // Never split a "$$" pair into two single-dollar delimiters.
    if (start > 0 && text.charAt(start - 1) === "$" && !isEscaped(text, start - 1)) {
      return null;
    }
    var close = -1;
    for (var i = start + 1; i < text.length; i += 1) {
      var ch = text.charAt(i);
      if (ch === "\n" || ch === "\r") {
        return null;
      }
      if (ch === "$" && !isEscaped(text, i)) {
        close = i;
        break;
      }
    }
    if (close === -1) {
      return null;
    }
    if (text.charAt(close + 1) === "$" && !isEscaped(text, close + 1)) {
      return null;
    }
    var inner = text.slice(start + 1, close);
    if (inner.length > opts.maxLength) {
      return null;
    }
    // No leading/trailing whitespace, no dangling backslash.
    if (!inner || inner !== inner.trim() || inner.charAt(inner.length - 1) === "\\") {
      return null;
    }
    // "$10 e $20" and similar amounts must survive untouched.
    if (/^[0-9]/.test(text.charAt(close + 1))) {
      return null;
    }
    if (!LETTER.test(inner) && !MATH_HINT.test(inner)) {
      return null;
    }
    return makeMatch(text, start, close + 1, inner, "inline", "dollar");
  }

  function matchParen(text, start, opts, open, closeToken, kind, mode) {
    var close = indexOfUnescaped(text, closeToken, start + open.length);
    if (close === -1) {
      return null;
    }
    var inner = text.slice(start + open.length, close);
    if (!inner.trim() || inner.length > opts.maxLength) {
      return null;
    }
    return makeMatch(text, start, close + closeToken.length, inner.trim(), mode, kind);
  }

  function matchEnvironment(text, start, opts) {
    var head = text.slice(start, start + 64);
    var name = head.match(ENVIRONMENT_RE);
    if (!name) {
      return null;
    }
    var env = name[1];
    if (!SINGLE_BODY_ENVS[env] && !BLOCK_ENVS[env]) {
      return null;
    }
    var endToken = "\\end{" + env + "}";
    var close = indexOfUnescaped(text, endToken, start + name[0].length);
    if (close === -1) {
      return null;
    }
    var end = close + endToken.length;
    var inner = text.slice(start + name[0].length, close);
    if (!inner.trim() || inner.length > opts.maxLength) {
      return null;
    }

    if (SINGLE_BODY_ENVS[env]) {
      return makeMatch(text, start, end, inner.trim(), "display", "environment", { environment: env });
    }

    // align/gather/... keep the body without the alignment tabs. The raw
    // environment is offered as a fallback for editors that accept it.
    var body = inner.replace(/[ \t]*&[ \t]*/g, " ").replace(/[ \t]+\n/g, "\n").trim();
    var preview = "\\begin{aligned}" + inner + "\\end{aligned}";
    return makeMatch(text, start, end, body, "display", "environment", {
      environment: env,
      latexAlt: text.slice(start, end),
      previewLatex: preview
    });
  }

  /**
   * Finds LaTeX formulas inside a plain text string.
   * @param {string} text
   * @param {object} [options]
   * @returns {Array<{start:number,end:number,raw:string,latex:string,mode:string,kind:string,latexAlt?:string}>}
   */
  function find(text, options) {
    var opts = normalize(options);
    if (typeof text !== "string" || !text) {
      return [];
    }

    var matches = [];
    var i = 0;
    var length = text.length;

    while (i < length) {
      var ch = text.charAt(i);
      var match = null;

      if (ch === "\\") {
        if (isEscaped(text, i)) {
          i += 1;
          continue;
        }
        var next = text.charAt(i + 1);
        if (opts.paren && next === "(") {
          match = matchParen(text, i, opts, "\\(", "\\)", "paren", "inline");
        } else if (opts.bracket && next === "[") {
          match = matchParen(text, i, opts, "\\[", "\\]", "bracket", "display");
        } else if (opts.environment && next === "b") {
          match = matchEnvironment(text, i, opts);
        }
        if (match) {
          matches.push(match);
          i = match.end;
          continue;
        }
        i += 2;
        continue;
      }

      if (ch === "$" && !isEscaped(text, i)) {
        if (opts.doubleDollar && text.charAt(i + 1) === "$") {
          match = matchDouble(text, i, opts);
        } else if (opts.dollar) {
          match = matchSingle(text, i, opts);
        }
        if (match) {
          matches.push(match);
          i = match.end;
          continue;
        }
      }

      i += 1;
    }

    return matches;
  }

  /**
   * Returns the LaTeX source that should be sent to the equation converter.
   */
  function candidateSources(match) {
    var list = [];
    if (match && match.latex) {
      list.push(match.latex);
    }
    if (match && match.latexAlt && list.indexOf(match.latexAlt) === -1) {
      list.push(match.latexAlt);
    }
    return list;
  }

  return {
    find: find,
    candidateSources: candidateSources,
    normalize: normalize,
    defaults: DEFAULTS
  };
});
