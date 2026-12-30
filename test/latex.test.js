"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const Latex = require("../scripts/latex.js");

function lats(text, options) {
  return Latex.find(text, options).map((m) => m.latex);
}

test("inline $...$", () => {
  assert.deepEqual(lats("seja $x^2 + y^2 = z^2$ no plano"), ["x^2 + y^2 = z^2"]);
});

test("display $$...$$ including line breaks", () => {
  const text = "Antes\n$$\n\\int_0^1 x\\,dx = \\frac{1}{2}\n$$\ndepois";
  const [match] = Latex.find(text);
  assert.equal(match.mode, "display");
  assert.equal(match.kind, "double");
  assert.equal(match.latex, "\\int_0^1 x\\,dx = \\frac{1}{2}");
  assert.equal(text.slice(match.start, match.end), "$$\n\\int_0^1 x\\,dx = \\frac{1}{2}\n$$");
});

test("\\[...\\] and \\(...\\)", () => {
  assert.deepEqual(lats("veja \\[a^2+b^2=c^2\\] e \\(\\alpha\\)"), [
    "a^2+b^2=c^2",
    "\\alpha"
  ]);
});

test("environments", () => {
  const equation = "\\begin{equation}E = mc^2\\end{equation}";
  assert.deepEqual(lats(equation), ["E = mc^2"]);

  const align = "\\begin{align}a &= b \\\\ c &= d\\end{align}";
  const [match] = Latex.find(align);
  assert.equal(match.mode, "display");
  assert.equal(match.environment, "align");
  assert.equal(match.latex, "\\begin{aligned}a &= b \\\\ c &= d\\end{aligned}");
  assert.equal(match.latexAlt, "a = b \\\\ c = d");
  assert.equal(match.previewLatex, match.latex);
});

test("unknown environments are ignored", () => {
  assert.deepEqual(lats("\\begin{itemize}\\item a\\end{itemize}"), []);
});

test("currency is not mistaken for math", () => {
  assert.deepEqual(lats("custa $5 e $6, ou $10,00 no total"), []);
  // a closed "$1$" is a formula; "$5$6" is still treated as money-ish text
  assert.deepEqual(lats("dá $1$ para qualquer $x$"), ["1", "x"]);
  assert.deepEqual(lats("$5$6"), []);
  assert.deepEqual(lats("R$ 5,00 e R$ 7,00"), []);
  assert.deepEqual(lats("$5,$6"), []);
  assert.deepEqual(lats("$ 5 $"), []);
});

test("escaped dollars are ignored", () => {
  assert.deepEqual(lats("preço em \\$ e \\$x\\$"), []);
  assert.deepEqual(lats("\\\\$x$"), ["x"]);
});

test("multiple formulas keep order and do not overlap", () => {
  const text = "$a$ e $$b$$ e \\(c\\)";
  const matches = Latex.find(text);
  assert.deepEqual(matches.map((m) => m.raw), ["$a$", "$$b$$", "\\(c\\)"]);
  for (let i = 1; i < matches.length; i += 1) {
    assert.ok(matches[i].start >= matches[i - 1].end);
  }
});

test("unclosed delimiters are ignored", () => {
  assert.deepEqual(lats("$x + y"), []);
  assert.deepEqual(lats("$$x + y"), []);
  assert.deepEqual(lats("\\[x + y"), []);
  assert.deepEqual(lats("preço \\$5"), []);
});

test("delimiters can be disabled", () => {
  assert.deepEqual(lats("$x$", { dollar: false }), []);
  assert.deepEqual(lats("$$x$$", { doubleDollar: false }), []);
  assert.deepEqual(lats("\\(x\\)", { paren: false }), []);
  assert.deepEqual(lats("\\[x\\]", { bracket: false }), []);
  assert.deepEqual(lats("\\begin{equation}x\\end{equation}", { environment: false }), []);
});

test("braces, subscripts and unicode letters", () => {
  assert.deepEqual(lats("$\\frac{a}{b}$"), ["\\frac{a}{b}"]);
  assert.deepEqual(lats("$a_{i,j}$"), ["a_{i,j}"]);
  assert.deepEqual(lats("$π$"), ["π"]);
});

test("candidateSources wraps align in an environment ONLYOFFICE accepts", () => {
  const raw = "\\begin{align}a &= b\\end{align}";
  const [match] = Latex.find(raw);
  assert.deepEqual(Latex.candidateSources(match), [
    "\\begin{aligned}a &= b\\end{aligned}",
    "a = b"
  ]);
});

test("toEditorLatex rewrites commands ONLYOFFICE does not import", () => {
  assert.equal(Latex.toEditorLatex("\\dfrac{a}{b}"), "\\frac{a}{b}");
  assert.equal(Latex.toEditorLatex("\\tfrac{a}{b}"), "\\frac{a}{b}");
  assert.equal(Latex.toEditorLatex("a \\qquad b"), "a \\quad\\quad b");
  assert.equal(Latex.toEditorLatex("\\boxed{x}"), "\\rect{x}");
  assert.equal(Latex.toEditorLatex("\\checkmark"), "\u2713");
  assert.equal(
    Latex.toEditorLatex("a \\xrightarrow[Y]{Z} b"),
    "a \\underset{Y}{\\overset{Z}{\\rightarrow}} b"
  );
  assert.equal(Latex.toEditorLatex("a \\xrightarrow{Z} b"), "a \\overset{Z}{\\rightarrow} b");
  assert.equal(Latex.toEditorLatex("\\bigg|_{dB}"), "|_{dB}");
  assert.equal(Latex.toEditorLatex("\\displaystyle \\frac{a}{b}"), "\\frac{a}{b}");
  assert.equal(Latex.toEditorLatex("100\\%"), "100%");
  assert.equal(Latex.toEditorLatex("a \\; b"), "a \u2005 b");
  assert.equal(Latex.toEditorLatex("\\left. x \\right|"), "\\left. x \\right|");
});

test("toEditorLatex protects words that contain function names", () => {
  // "carga" contains "arg" and "tank" contains "tan"; the importer splits
  // them into operators and drops the leading letters unless they are \text.
  assert.equal(Latex.toEditorLatex("R_{carga}"), "R_{\\text{carga}}");
  assert.equal(Latex.toEditorLatex("Z_{tank}"), "Z_{\\text{tank}}");
  assert.equal(Latex.toEditorLatex("\\text{algo}"), "\\text{algo}");
  assert.equal(Latex.toEditorLatex("\\infty"), "\\infty");
  assert.equal(Latex.toEditorLatex("V_s"), "V_s");
  assert.equal(Latex.toEditorLatex("\\operatorname{argmax}_x"), "\\operatorname{\\text{argmax}}_x");
});

test("symbols split by the importer are sent as Unicode", () => {
  // "\lesssim" was imported as "≤" + "sssim", "\supset" as "sup" + "set".
  assert.equal(Latex.toEditorLatex("\\lesssim"), "≲");
  assert.equal(Latex.toEditorLatex("\\gtrsim"), "≳");
  assert.equal(Latex.toEditorLatex("\\supset"), "⊃");
  assert.equal(Latex.toEditorLatex("\\implies"), "⟹");
  assert.equal(Latex.toEditorLatex("\\land"), "∧");
});

test("toEditorLatex keeps formulas that already work untouched", () => {
  [
    "\\frac{a}{b}",
    "R_S \\parallel R_L",
    "\\left|1 + Q^2\\right|^2",
    "\\text{versus}"
  ].forEach((item) => {
    assert.equal(Latex.toEditorLatex(item), item);
  });
});

test("toEditorLatex renders function names as upright text", () => {
  // "\max" and friends become an m:func with an empty argument, which shows
  // a placeholder box; \mathrm{...} is plain text.
  assert.equal(Latex.toEditorLatex("P_{\\max}"), "P_{\\text{max}}");
  assert.equal(Latex.toEditorLatex("\\log_{10} x"), "\\text{log}_{10} x");
  assert.equal(Latex.toEditorLatex("\\arctan x"), "\\text{arctan} x");
});

test("formulas from the pass-band document become importer friendly", () => {
  const samples = [
    "\\frac{P}{P_{\\max}} = \\frac{1}{1 + Q^2\\left(\\dfrac{f}{f_0} - \\dfrac{f_0}{f}\\right)^2}",
    "Q = \\frac{R}{\\omega_0 L}, \\qquad R = R_S \\parallel R_L, \\qquad \\omega_0 = \\frac{1}{\\sqrt{LC}}",
    "\\boxed{\\Delta f_{3dB} = f_+ - f_- = \\frac{f_0}{Q}}",
    "\\frac{P}{P_{\\max}}\\bigg|_{dB} = -10\\log_{10}\\left[1 + Q^2\\left(\\frac{f}{f_0} - \\frac{f_0}{f}\\right)^2\\right]",
    "\\mathbf{V} = \\frac{\\mathbf{V_s}}{1 + R_S/R_L + R_S Y} \\xrightarrow{Y\\to\\infty} 0"
  ];
  samples.forEach((item) => {
    const source = Latex.toEditorLatex(item);
    assert.doesNotMatch(source, /\\(dfrac|tfrac|qquad|boxed|bigg|xrightarrow)\b/);
  });
});
