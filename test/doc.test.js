"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const Doc = require("../scripts/doc.js");

let nextInternalId = 1;

/* ------------------------------------------------------------------ */
/* A very small fake ONLYOFFICE document used to exercise the commands */
/* ------------------------------------------------------------------ */

function makeParagraph(text) {
  const paragraph = {
    text,
    internalId: "p" + nextInternalId++,
    jc: null,
    styles: [],
    children: [],
    AddElement(element) {
      paragraph.children.push(element);
      paragraph.text += "⟦math⟧";
      return true;
    },
    GetClassType: () => "paragraph",
    GetText: () => paragraph.text,
    GetInternalId: () => paragraph.internalId,
    SetJc(value) {
      paragraph.jc = value;
      return true;
    },
    GetRange(start, end) {
      return makeRange(paragraph, start, end - start);
    },
    Search(raw) {
      const ranges = [];
      let from = 0;
      for (;;) {
        const start = paragraph.text.indexOf(raw, from);
        if (start === -1) break;
        ranges.push(makeRange(paragraph, start, raw.length));
        from = start + raw.length;
      }
      return ranges;
    },
  };
  return paragraph;
}

function makeRange(paragraph, start, length) {
  const range = {
    start,
    end: start + length,
    Select() {
      paragraph.doc.selection = { paragraph, start: range.start, end: range.end };
      return true;
    },
  };
  const apply = (prop) => (value) => {
    paragraph.styles.push({ start: range.start, end: range.end, prop, value });
  };
  range.SetFontFamily = apply("font");
  range.SetFontSize = apply("size");
  range.SetColor = apply("color");
  range.SetHighlight = apply("highlight");
  return range;
}

function makeContent(elements) {
  return {
    elements,
    GetElementsCount: () => elements.length,
    GetElement: (index) => elements[index],
  };
}

function makeTable(rows) {
  return {
    GetClassType: () => "table",
    GetAllCells: () =>
      rows.flat().map((text) => ({
        GetContent: () => makeContent([makeParagraph(text)]),
      })),
  };
}

function createDocument(content, options = {}) {
  const doc = {
    elements: content.map((item) =>
      typeof item === "string" ? makeParagraph(item) : item
    ),
    selection: null,
    history: 0,
    math: [],
    GetElementsCount: () => doc.elements.length,
    GetElement: (index) => doc.elements[index],
    CreateNewHistoryPoint() {
      doc.history += 1;
      return true;
    },
    CreateParagraph() {
      return makeParagraph("");
    },
    InsertContent(content) {
      doc.insertedContent = content;
      return true;
    },
    GetCurrentParagraph: () => doc.elements[0],
    GetRangeBySelect: () => {
      if (!doc.selection) return null;
      const paragraph = doc.selection.paragraph;
      return {
        GetText: () => paragraph.text.slice(doc.selection.start, doc.selection.end),
      };
    },
    AddMathEquation(latex, format) {
      const selection = doc.selection;
      if (!selection) return false;
      if (options.reject && options.reject.test(latex)) return false;
      const { paragraph } = selection;
      paragraph.text =
        paragraph.text.slice(0, selection.start) + "⟦math⟧" + paragraph.text.slice(selection.end);
      doc.math.push({ latex, format, paragraph });
      doc.selection = null;
      return true;
    },
  };
  // let ranges reach the document (for Select)
  for (const element of doc.elements) {
    if (element.GetClassType && element.GetClassType() === "paragraph") {
      element.doc = doc;
    }
  }
  return doc;
}

function findById(elements, id) {
  for (const element of elements) {
    if (!element) continue;
    const type = element.GetClassType ? element.GetClassType() : "";
    if (type === "paragraph" && element.GetInternalId() === id) return element;
    if (type === "table") {
      for (const cell of element.GetAllCells()) {
        const found = findById(cell.GetContent().elements, id);
        if (found) return found;
      }
    }
    if (type === "blockLvlSdt") {
      const found = findById(element.GetContent().elements, id);
      if (found) return found;
    }
  }
  return null;
}

function withApi(doc, fn) {
  globalThis.Api = {
    GetDocument: () => doc,
    GetByInternalId: (id) => findById(doc.elements, id),
    CreateMath: (latex, format) => ({ GetClassType: () => "math", latex, format }),
    CreateParagraph: () => doc.CreateParagraph(),
  };
  globalThis.Asc = { scope: { arg: undefined } };
  try {
    return fn();
  } finally {
    delete globalThis.Api;
    delete globalThis.Asc;
  }
}

function call(name, arg) {
  globalThis.Asc.scope.arg = arg;
  return Doc[name]();
}

/* ------------------------------------------------------------------ */

test("collect returns candidate paragraphs, including table cells", () => {
  const doc = createDocument([
    "Texto sem fórmula.",
    "Energia: $E = mc^2$.",
    makeTable([["célula com \\[a^2\\]", "nada"]]),
  ]);

  const result = withApi(doc, () => call("collect", { dollar: true, brace: true }));

  assert.deepEqual(result.texts, ["Energia: $E = mc^2$.", "célula com \\[a^2\\]"]);
  assert.equal(result.truncated, false);
});

test("collect respects disabled delimiters", () => {
  const doc = createDocument(["$x$", "\\(y\\)", "\\begin{equation}z\\end{equation}"]);
  const result = withApi(doc, () => call("collect", { dollar: false, paren: false, environment: false }));
  assert.deepEqual(result.texts, []);
});

test("convert uses offsets, not stale Search() marks", () => {
  const paragraph = makeParagraph("Antes $x^2$ e $y^2$ fim.");
  // ONLYOFFICE answers Search() with stale marks after an edit; the command
  // must use the character offsets and GetRange() instead.
  paragraph.Search = () => {
    throw new Error("Search() must not be used when offsets are available");
  };
  const doc = createDocument([paragraph]);

  const plan = [
    {
      text: paragraph.text,
      items: [
        { raw: "$x^2$", start: 6, sources: ["x^2"], display: false },
        { raw: "$y^2$", start: 14, sources: ["y^2"], display: false },
      ],
    },
  ];

  const stats = withApi(doc, () => call("convert", plan));

  assert.equal(stats.converted, 2);
  assert.equal(paragraph.text, "Antes ⟦math⟧ e ⟦math⟧ fim.");
});

test("convert replaces every occurrence and counts equations", () => {
  const doc = createDocument([
    "Antes $x^2$ e $x^2$ depois.",
    "Outra: $$\\frac{a}{b}$$.",
    "Sem fórmula.",
  ]);

  const plan = [
    {
      text: "Antes $x^2$ e $x^2$ depois.",
      items: [
        { raw: "$x^2$", start: 6, sources: ["x^2"], display: false },
        { raw: "$x^2$", start: 14, sources: ["x^2"], display: false },
      ],
    },
    {
      text: "Outra: $$\\frac{a}{b}$$.",
      items: [{ raw: "$$\\frac{a}{b}$$", start: 7, sources: ["\\frac{a}{b}"], display: true }],
    },
  ];

  const stats = withApi(doc, () => call("convert", plan));

  assert.equal(stats.converted, 3);
  assert.equal(stats.failed.length, 0);
  assert.equal(stats.paragraphs, 2);
  assert.equal(doc.elements[0].text, "Antes ⟦math⟧ e ⟦math⟧ depois.");
  assert.equal(doc.elements[1].text, "Outra: ⟦math⟧.");
  assert.deepEqual(
    doc.math.map((m) => m.format),
    ["latex", "latex", "latex"]
  );
  assert.equal(doc.history, 1, "a single undo point");
});

test("convert centres a paragraph that only holds a display equation", () => {
  const doc = createDocument(["$$a + b$$"]);
  const plan = [{ text: "$$a + b$$", items: [{ raw: "$$a + b$$", sources: ["a + b"], display: true }] }];
  withApi(doc, () => call("convert", plan));
  assert.equal(doc.elements[0].jc, "center");
});

test("convert resolves a paragraph by its internal id", () => {
  const doc = createDocument(["Texto $x$ e $y$"]);
  const id = doc.elements[0].GetInternalId();
  const plan = {
    paragraphId: id,
    text: "texto desatualizado",
    items: [{ raw: "$x$", sources: ["x"] }],
  };
  const stats = withApi(doc, () => call("convert", plan));
  assert.equal(stats.converted, 1);
  assert.equal(doc.elements[0].text, "Texto ⟦math⟧ e $y$");
});

test("convert falls back to the paragraph text when the id is unknown", () => {
  const doc = createDocument(["Texto $x$"]);
  const plan = {
    paragraphId: "nao-existe",
    text: "Texto $x$",
    items: [{ raw: "$x$", sources: ["x"] }],
  };
  const stats = withApi(doc, () => call("convert", plan));
  assert.equal(stats.converted, 1);
  assert.equal(doc.elements[0].text, "Texto ⟦math⟧");
});

test("convert skips paragraphs edited after the scan", () => {
  const doc = createDocument(["Texto alterado $x$"]);
  const plan = [{ text: "Texto original $x$", items: [{ raw: "$x$", sources: ["x"] }] }];
  const stats = withApi(doc, () => call("convert", plan));
  assert.equal(stats.converted, 0);
  assert.equal(stats.skipped, 1);
  assert.equal(doc.elements[0].text, "Texto alterado $x$");
});

test("convert falls back to the alternative source and reports failures", () => {
  const doc = createDocument(["\\begin{align}a &= b\\end{align}"]);
  const plan = [
    {
      text: "\\begin{align}a &= b\\end{align}",
      items: [
        {
          raw: "\\begin{align}a &= b\\end{align}",
          sources: ["a = b", "\\begin{align}a &= b\\end{align}"],
          display: true,
        },
      ],
    },
  ];
  // the first source is rejected, the fallback is accepted
  const stats = withApi(doc, () => {
    globalThis.Api.GetDocument().AddMathEquation = ((original) => (latex, format) =>
      latex === "a = b" ? false : original(latex, format))(
      globalThis.Api.GetDocument().AddMathEquation
    );
    return call("convert", plan);
  });
  assert.equal(stats.converted, 1);
  assert.equal(doc.elements[0].text, "⟦math⟧");
});

test("convert never loops on a source the editor rejects", () => {
  const doc = createDocument(["$\\bad$"], { reject: /\\bad/ });
  const plan = [{ text: "$\\bad$", items: [{ raw: "$\\bad$", sources: ["\\bad"] }] }];
  const stats = withApi(doc, () => call("convert", plan));
  assert.equal(stats.converted, 0);
  assert.deepEqual(stats.failed, ["$\\bad$"]);
  assert.equal(doc.elements[0].text, "$\\bad$", "text untouched");
});

test("convert converts the longest delimiter first", () => {
  const doc = createDocument(["$$x$$"]);
  const plan = [
    {
      text: "$$x$$",
      items: [
        { raw: "$x$", sources: ["x"] },
        { raw: "$$x$$", sources: ["x"] },
      ],
    },
  ];
  const stats = withApi(doc, () => call("convert", plan));
  assert.equal(stats.converted, 1);
  assert.equal(doc.elements[0].text, "⟦math⟧");
});

test("style applies formatting ranges without touching the text", () => {
  const doc = createDocument(["Veja $\\alpha + \\beta$ aqui."]);
  const plan = {
    settings: { font: "Courier New", size: 11, color: "#1B3A6B", highlight: "lightGray" },
    paragraphs: [{ text: "Veja $\\alpha + \\beta$ aqui.", raws: ["$\\alpha + \\beta$"] }],
  };
  const stats = withApi(doc, () => call("style", plan));
  assert.equal(stats.styled, 1);
  assert.deepEqual(
    doc.elements[0].styles.map((s) => [s.prop, s.value]),
    [
      ["font", "Courier New"],
      ["size", 11],
      ["color", "#1B3A6B"],
      ["highlight", "lightGray"],
    ]
  );
  assert.equal(doc.elements[0].text, "Veja $\\alpha + \\beta$ aqui.");
});

test("insert creates a centred paragraph for a display equation", () => {
  const doc = createDocument([""]);
  const result = withApi(doc, () => call("insert", { latex: "E = mc^2", display: true }));
  assert.equal(result.ok, true);
  assert.equal(result.mode, "display");
  const inserted = doc.insertedContent[0];
  assert.equal(inserted.jc, "center");
  assert.equal(inserted.text, "⟦math⟧");
  assert.equal(inserted.children[0].latex, "E = mc^2");
});

test("insert falls back to AddMathEquation when CreateMath is missing", () => {
  const doc = createDocument([""]);
  doc.selection = { paragraph: doc.elements[0], start: 0, end: 0 };
  const result = withApi(doc, () => {
    delete globalThis.Api.CreateMath;
    return call("insert", { latex: "E = mc^2", display: true });
  });
  assert.equal(result.ok, true);
  assert.equal(result.mode, "inline");
  assert.equal(doc.elements[0].jc, "center");
  assert.equal(doc.elements[0].text, "⟦math⟧");
});

test("insert refuses an empty formula", () => {
  const doc = createDocument([""]);
  const result = withApi(doc, () => call("insert", { latex: "   " }));
  assert.equal(result.ok, false);
  assert.equal(result.reason, "empty");
});

test("readSelection returns the selected text", () => {
  const doc = createDocument(["abc $x$ def"]);
  doc.selection = { paragraph: doc.elements[0], start: 4, end: 7 };
  const result = withApi(doc, () => call("readSelection"));
  assert.deepEqual(result, { text: "$x$" });
});

test("convertSelection strips delimiters", () => {
  for (const [selection, expected] of [
    ["$$x^2$$", "x^2"],
    ["$x$", "x"],
    ["\\[x\\]", "x"],
    ["\\(x\\)", "x"],
    ["x", "x"],
  ]) {
    const doc = createDocument([selection]);
    doc.selection = { paragraph: doc.elements[0], start: 0, end: selection.length };
    const result = withApi(doc, () => call("convertSelection"));
    assert.equal(result.ok, true);
    assert.equal(result.latex, expected);
  }
});

test("convertSelection reports an empty selection", () => {
  const doc = createDocument([""]);
  doc.selection = { paragraph: doc.elements[0], start: 0, end: 0 };
  const result = withApi(doc, () => call("convertSelection"));
  assert.equal(result.ok, false);
  assert.equal(result.reason, "no-selection");
});
