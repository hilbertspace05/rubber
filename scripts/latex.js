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
    // "$1$" is a formula, "$5 e $6" and "$10,00" are money.
    if (!LETTER.test(inner) && !MATH_HINT.test(inner) && !/^[0-9]+([.,][0-9]+)?$/.test(inner)) {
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

    // ONLYOFFICE understands "aligned"/"gathered" but not the top level
    // "align"/"gather" environments. The body keeps "&" and "\\", which the
    // wrapped form uses for alignment.
    var wrapper = BLOCK_WRAPPERS[env] || "aligned";
    var wrapped = "\\begin{" + wrapper + "}" + inner + "\\end{" + wrapper + "}";
    var body = inner.replace(/[ \t]*&[ \t]*/g, " ").replace(/[ \t]+\n/g, "\n").trim();
    return makeMatch(text, start, end, wrapped, "display", "environment", {
      environment: env,
      latexAlt: body,
      previewLatex: wrapped
    });
  }

  /* ------------------------------------------------------------------ *
   * ONLYOFFICE's LaTeX importer (AddMathEquation) is narrower than       *
   * KaTeX: a few common commands are unknown and are inserted as literal *
   * "\command" text. toEditorLatex() rewrites those commands to the form *
   * the importer does understand.                                        *
   * ------------------------------------------------------------------ */

  // Environments accepted by AddMathEquation -> wrapper we can use.
  var BLOCK_WRAPPERS = {
    align: "aligned",
    "align*": "aligned",
    aligned: "aligned",
    alignedat: "aligned",
    flalign: "aligned",
    "flalign*": "aligned",
    split: "aligned",
    multline: "aligned",
    "multline*": "aligned",
    eqnarray: "aligned",
    "eqnarray*": "aligned",
    gather: "gathered",
    "gather*": "gathered",
    gathered: "gathered"
  };

  var ENV_ALIASES = {
    align: "aligned",
    "align*": "aligned",
    alignedat: "aligned",
    flalign: "aligned",
    "flalign*": "aligned",
    split: "aligned",
    multline: "aligned",
    "multline*": "aligned",
    eqnarray: "aligned",
    "eqnarray*": "aligned",
    gather: "gathered",
    "gather*": "gathered"
  };

  // "\dfrac" -> "\frac" and friends.
  var COMMAND_ALIASES = {
    dfrac: "frac",
    tfrac: "frac",
    boxed: "rect",
    middle: "mid",
    stackrel: "overset"
  };

  // Commands the importer renders as literal text; dropping them keeps the
  // content readable.
  var DROPPED_COMMANDS = {
    displaystyle: true,
    textstyle: true,
    scriptstyle: true,
    scriptscriptstyle: true,
    nonumber: true,
    notag: true,
    hline: true,
    big: true,
    Big: true,
    bigg: true,
    Bigg: true,
    bigl: true,
    bigr: true,
    Bigl: true,
    Bigr: true,
    biggl: true,
    biggr: true,
    Biggl: true,
    Biggr: true,
    bigm: true,
    Bigm: true,
    biggm: true,
    Biggm: true
  };

  // Spacing commands -> the spacing characters the importer accepts.
  // (Its "\thinspace"/"\ensp"… aliases loop forever, so use raw spaces.)
  var SPACING = {
    ",": "\u2009",
    thinspace: "\u2009",
    ":": "\u205f",
    medspace: "\u205f",
    ";": "\u2005",
    thickspace: "\u2005",
    "!": "",
    negthinspace: "",
    negmedspace: "",
    enskip: "\u2002",
    enspace: "\u2002",
    qquad: "\\quad\\quad",
    hfill: " ",
    ">": "\u205f"
  };

  // Function names the importer turns into an m:func element. Without an
  // argument (e.g. "P_{\max}") that element shows an empty placeholder box,
  // so render them as plain upright text instead.
  var FUNCTIONS = {};
  (
    "arcsin asin sin arcsinh asinh sinh arcsec sec asec arcsech asech sech " +
    "arccos acos cos arccosh acosh cosh arccsc acsc csc arccsch acsch csch " +
    "arctan atan tan arctanh atanh tanh arccot acot cot arccoth acoth coth " +
    "arg det exp inf lim min max def dim gcd ker log Pr deg erf hom lg ln sup sgn"
  )
    .split(" ")
    .forEach(function (name) {
      FUNCTIONS[name] = true;
    });

  // Symbols the importer either rejects or splits on a shorter prefix
  // ("\lesssim" became "≤sssim", "\supset" became "sup set"). A raw Unicode
  // character is always taken literally, so use those instead.
  var SYMBOLS = {
    lesssim: "\u2272",
    gtrsim: "\u2273",
    leqslant: "\u2a7d",
    geqslant: "\u2a7e",
    lessapprox: "\u2a85",
    gtrapprox: "\u2a86",
    lessgtr: "\u2276",
    gtrless: "\u2277",
    lesseqgtr: "\u22da",
    gtreqless: "\u22db",
    lessdot: "\u22d6",
    gtrdot: "\u22d7",
    precsim: "\u227e",
    succsim: "\u227f",
    precapprox: "\u2ab7",
    succapprox: "\u2ab8",
    subsetneq: "\u228a",
    supsetneq: "\u228b",
    supset: "\u2283",
    supseteq: "\u2287",
    nleq: "\u2270",
    ngeq: "\u2271",
    nless: "\u226e",
    ngtr: "\u226f",
    nleqslant: "\u2a87",
    ngeqslant: "\u2a88",
    triangleq: "\u225c",
    implies: "\u27f9",
    impliedby: "\u27f8",
    iff: "\u27fa",
    land: "\u2227",
    lor: "\u2228",
    varnothing: "\u2205",
    smallsetminus: "\u2216",
    setminus: "\u2216",
    lVert: "\u2016",
    rVert: "\u2016",
    Vert: "\u2016",
    vert: "|"
  };

  // Extensible arrows -> \overset/\underset over the plain arrow.
  var EXTENSIBLE_ARROWS = {
    xrightarrow: "rightarrow",
    xleftarrow: "leftarrow",
    xleftrightarrow: "leftrightarrow",
    xRightarrow: "Rightarrow",
    xLeftarrow: "Leftarrow",
    xLeftrightarrow: "Leftrightarrow",
    xmapsto: "mapsto",
    xlongrightarrow: "longrightarrow",
    xlongleftarrow: "longleftarrow"
  };

  function isFunctionWord(word) {
    for (var name in FUNCTIONS) {
      if (Object.prototype.hasOwnProperty.call(FUNCTIONS, name) && word.indexOf(name) !== -1) {
        return true;
      }
    }
    return false;
  }

  /**
   * The importer recognises function names inside words: "R_{carga}" became
   * "R" with an "arg" operator and lost the "c". Wrap those words in \text{}
   * (the only construct the importer treats literally).
   */
  function protectWords(text) {
    var out = "";
    var stack = [];
    var pendingText = false;
    var i = 0;
    while (i < text.length) {
      var ch = text.charAt(i);
      if (ch === "\\") {
        var command = /^\\([A-Za-z]+)/.exec(text.slice(i));
        if (command) {
          out += command[0];
          i += command[0].length;
          pendingText = command[1] === "text";
          continue;
        }
        out += ch + text.charAt(i + 1);
        i += 2;
        continue;
      }
      if (ch === "{") {
        stack.push(pendingText);
        pendingText = false;
        out += ch;
        i += 1;
        continue;
      }
      if (ch === "}") {
        stack.pop();
        out += ch;
        i += 1;
        continue;
      }
      if (/[A-Za-z]/.test(ch)) {
        var run = /^[A-Za-z]+/.exec(text.slice(i))[0];
        pendingText = false;
        var literal = false;
        for (var s = 0; s < stack.length; s += 1) {
          if (stack[s]) {
            literal = true;
            break;
          }
        }
        if (literal || run.length < 2 || !isFunctionWord(run)) {
          out += run;
        } else {
          out += "\\text{" + run + "}";
        }
        i += run.length;
        continue;
      }
      if (pendingText && !/\s/.test(ch)) {
        pendingText = false;
      }
      out += ch;
      i += 1;
    }
    return out;
  }

  function readGroup(text, index) {
    var open = text.charAt(index);
    if (open !== "{" && open !== "[") {
      return null;
    }
    var close = open === "{" ? "}" : "]";
    var depth = 0;
    for (var i = index; i < text.length; i += 1) {
      var ch = text.charAt(i);
      if (ch === "\\") {
        i += 1;
        continue;
      }
      if (ch === open) {
        depth += 1;
      } else if (ch === close) {
        depth -= 1;
        if (depth === 0) {
          return { value: text.slice(index + 1, i), end: i + 1 };
        }
      }
    }
    return null;
  }

  function replaceExtensibleArrows(text) {
    var out = "";
    var i = 0;
    while (i < text.length) {
      if (text.charAt(i) === "\\") {
        var head = /^\\(x[A-Za-z]*arrow)/.exec(text.slice(i));
        if (head && EXTENSIBLE_ARROWS[head[1]]) {
          var j = i + head[0].length;
          var below = null;
          var above = null;
          var group;
          while (j < text.length && /\s/.test(text.charAt(j))) {
            j += 1;
          }
          if (text.charAt(j) === "[") {
            group = readGroup(text, j);
            if (group) {
              below = group.value;
              j = group.end;
            }
          }
          while (j < text.length && /\s/.test(text.charAt(j))) {
            j += 1;
          }
          if (text.charAt(j) === "{") {
            group = readGroup(text, j);
            if (group) {
              above = group.value;
              j = group.end;
            }
          }
          var base = "\\" + EXTENSIBLE_ARROWS[head[1]];
          var replacement = base;
          if (above !== null && below !== null) {
            replacement = "\\underset{" + below + "}{\\overset{" + above + "}{" + base + "}}";
          } else if (above !== null) {
            replacement = "\\overset{" + above + "}{" + base + "}";
          }
          out += replacement;
          i = j;
          continue;
        }
        if (head) {
          // x*arrow we do not know: keep the plain arrow instead of failing.
          out += "\\rightarrow";
          i += head[0].length;
          continue;
        }
      }
      out += text.charAt(i);
      i += 1;
    }
    return out;
  }

  /**
   * Rewrites LaTeX so ONLYOFFICE's importer shows the formula instead of
   * literal "\command" text. KaTeX previews keep using the original source.
   */
  function toEditorLatex(latex) {
    var out = String(latex === undefined || latex === null ? "" : latex);
    if (!out) {
      return "";
    }

    out = replaceExtensibleArrows(out);

    // \begin{align} -> \begin{aligned}, etc.
    out = out.replace(/\\(begin|end)\{([A-Za-z]+\*?)\}/g, function (all, side, name) {
      var alias = ENV_ALIASES[name];
      return alias ? "\\" + side + "{" + alias + "}" : all;
    });

    // Drop metadata commands together with their argument.
    var guard = 0;
    var dropped;
    while ((dropped = /\\(tag|label|hspace|vspace|cline)\s*\{/g.exec(out)) && guard < 200) {
      guard += 1;
      var at = dropped.index + dropped[0].length - 1;
      var group = readGroup(out, at);
      if (!group) {
        break;
      }
      out = out.slice(0, dropped.index) + out.slice(group.end);
    }

    // Aliases, function names, dropped commands and spacing.
    out = out.replace(/\\([A-Za-z]+)/g, function (all, name) {
      if (SYMBOLS[name] !== undefined) {
        return SYMBOLS[name];
      }
      if (COMMAND_ALIASES[name]) {
        return "\\" + COMMAND_ALIASES[name];
      }
      if (FUNCTIONS[name]) {
        // \text (not \mathrm): the importer splits "arctan" into "ar" plus a
        // "tan" operator, which leaves an empty argument placeholder behind.
        return "\\text{" + name + "}";
      }
      if (DROPPED_COMMANDS[name]) {
        return "";
      }
      if (SPACING[name] !== undefined) {
        return SPACING[name];
      }
      return all;
    });

    // Punctuation spacing commands use a single non letter.
    out = out.replace(/\\([,;:!>])/g, function (all, name) {
      return SPACING[name];
    });

    out = out.replace(/\\checkmark\b/g, "\u2713");
    out = out.replace(/\\([%&#$])/g, function (all, name) {
      return name;
    });

    out = protectWords(out);

    out = out.replace(/[ \t]{2,}/g, " ").trim();

    // A bare "\\" outside an environment is literal text for the importer.
    if (out.indexOf("\\\\") !== -1 && out.indexOf("\\begin{") === -1) {
      out = "\\begin{aligned}" + out + "\\end{aligned}";
    }
    return out;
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
    function add(latex) {
      var source = toEditorLatex(latex);
      if (source && list.indexOf(source) === -1) {
        list.push(source);
      }
    }
    if (match) {
      add(match.latex);
      add(match.latexAlt);
    }
    return list;
  }

  return {
    find: find,
    candidateSources: candidateSources,
    toEditorLatex: toEditorLatex,
    normalize: normalize,
    defaults: DEFAULTS
  };
});
