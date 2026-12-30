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
  assert.equal(match.latex, "a = b \\\\ c = d");
  assert.equal(match.latexAlt, align);
  assert.equal(match.previewLatex, "\\begin{aligned}a &= b \\\\ c &= d\\end{aligned}");
});

test("unknown environments are ignored", () => {
  assert.deepEqual(lats("\\begin{itemize}\\item a\\end{itemize}"), []);
});

test("currency is not mistaken for math", () => {
  assert.deepEqual(lats("custa $5 e $6, ou $10,00 no total"), []);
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

test("candidateSources offers a fallback for block environments", () => {
  const raw = "\\begin{align}a &= b\\end{align}";
  const [match] = Latex.find(raw);
  assert.deepEqual(Latex.candidateSources(match), ["a = b", raw]);
});
