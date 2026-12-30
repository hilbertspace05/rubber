/*
 * Test harness mock for the ONLYOFFICE plugin SDK.
 *
 * It implements just enough of the editor to exercise the panel end to end:
 * callCommand, Asc.scope and a small in-memory document.
 *
 * Open index.html?harness=1 to use it (development only).
 */
(function (window) {
  "use strict";

  var params = String(window.location.search || "");
  var langMatch = params.match(/[?&]lang=([a-zA-Z-]+)/);
  var lang = langMatch ? langMatch[1] : "pt-BR";

  function makeRange(doc, paragraph, start, length) {
    var range = {
      start: start,
      end: start + length,
      Select: function () {
        doc.selection = { paragraph: paragraph, start: range.start, end: range.end };
        return true;
      }
    };
    function apply(prop) {
      return function (value) {
        paragraph.styles.push({ start: range.start, end: range.end, prop: prop, value: value });
        doc.lastStyle = { prop: prop, value: value };
        return range;
      };
    }
    range.SetFontFamily = apply("font");
    range.SetFontSize = apply("size");
    range.SetColor = apply("color");
    range.SetHighlight = apply("highlight");
    return range;
  }

  var internalId = 0;

  function makeParagraph(text) {
    internalId += 1;
    var paragraph = {
      text: text,
      internalId: "mock-paragraph-" + internalId,
      styles: [],
      jc: null,
      GetInternalId: function () {
        return paragraph.internalId;
      },
      GetClassType: function () {
        return "paragraph";
      },
      GetText: function () {
        return paragraph.text;
      },
      SetJc: function (value) {
        paragraph.jc = value;
        return true;
      },
      Search: function (needle) {
        var ranges = [];
        var from = 0;
        for (;;) {
          var index = paragraph.text.indexOf(needle, from);
          if (index === -1) {
            break;
          }
          ranges.push(makeRange(mockDoc, paragraph, index, needle.length));
          from = index + needle.length;
        }
        return ranges;
      },
      AddElement: function () {
        return true;
      },
      RemoveAllElements: function () {
        paragraph.text = "";
        return true;
      }
    };
    return paragraph;
  }

  function makeContent(elements) {
    return {
      elements: elements,
      GetElementsCount: function () {
        return elements.length;
      },
      GetElement: function (index) {
        return elements[index];
      }
    };
  }

  var mockDoc = {
    selection: null,
    history: 0,
    math: [],
    lastStyle: null,
    elements: [],
    GetElementsCount: function () {
      return mockDoc.elements.length;
    },
    GetElement: function (index) {
      return mockDoc.elements[index];
    },
    GetCurrentParagraph: function () {
      if (mockDoc.selection) {
        return mockDoc.selection.paragraph;
      }
      return mockDoc.elements[0];
    },
    findById: function (id) {
      return findById(mockDoc.elements, id);
    },
    CreateNewHistoryPoint: function () {
      mockDoc.history += 1;
      return true;
    },
    GetRangeBySelect: function () {
      if (!mockDoc.selection) {
        return null;
      }
      var selection = mockDoc.selection;
      return {
        GetText: function () {
          return selection.paragraph.text.slice(selection.start, selection.end);
        }
      };
    },
    AddMathEquation: function (latex, format) {
      if (/\\invalid/.test(latex)) {
        return false;
      }
      var selection = mockDoc.selection;
      if (!selection) {
        var current = mockDoc.GetCurrentParagraph();
        current.text = current.text + " ⟨equação⟩";
        mockDoc.math.push({ latex: latex, format: format, paragraph: current });
        return true;
      }
      var paragraph = selection.paragraph;
      paragraph.text =
        paragraph.text.slice(0, selection.start) + "⟨equação⟩" + paragraph.text.slice(selection.end);
      mockDoc.math.push({ latex: latex, format: format, paragraph: paragraph });
      mockDoc.selection = null;
      return true;
    },
    GetText: function () {
      return mockDoc.elements
        .map(function (element) {
          return element.GetText ? element.GetText() : "";
        })
        .join("\n");
    },
    InsertContent: function (content) {
      var current = mockDoc.GetCurrentParagraph();
      var index = mockDoc.elements.indexOf(current);
      if (index === -1) {
        return false;
      }
      var additions = content.filter(function (element) {
        return element && element.GetClassType && element.GetClassType() === "paragraph";
      });
      mockDoc.elements.splice.apply(mockDoc.elements, [index + 1, 0].concat(additions));
      return true;
    }
  };

  function reset() {
    mockDoc.selection = null;
    mockDoc.math = [];
    mockDoc.lastStyle = null;
    mockDoc.history = 0;

    var first = makeParagraph("A equivalência mais famosa da física: $E = mc^2$.");
    var second = makeParagraph(
      "As raízes da equação quadrática são $$x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}$$"
    );
    var third = makeParagraph(
      "Também funciona em linha, como \\(\\alpha + \\beta = \\gamma\\), ou em bloco: \\[\\int_0^1 x^2\\,dx = \\frac{1}{3}\\]."
    );
    var fourth = makeParagraph(
      "Preços: R$ 5,00 e R$ 7,00. Valores como $5 e $6 também não são fórmulas."
    );
    var fifth = makeParagraph(
      "Uma série famosa: $\\sum_{n=1}^{\\infty} \\frac{1}{n^2} = \\frac{\\pi^2}{6}$."
    );

    var cellA = makeParagraph("Tabela: $\\sqrt{a^2 + b^2}$");
    var cellB = makeParagraph("sem fórmula");
    var table = {
      GetClassType: function () {
        return "table";
      },
      GetAllCells: function () {
        return [cellA, cellB].map(function (cell) {
          return {
            GetContent: function () {
              return makeContent([cell]);
            }
          };
        });
      }
    };

    mockDoc.elements = [first, second, third, fourth, fifth, table];
    return mockDoc;
  }

  reset();

  function findById(elements, id) {
    for (var i = 0; i < elements.length; i += 1) {
      var element = elements[i];
      if (!element) {
        continue;
      }
      var type = element.GetClassType ? element.GetClassType() : "";
      if (type === "paragraph" && element.GetInternalId() === id) {
        return element;
      }
      if (type === "table") {
        var cells = element.GetAllCells();
        for (var c = 0; c < cells.length; c += 1) {
          var found = findById(cells[c].GetContent().elements, id);
          if (found) {
            return found;
          }
        }
      }
    }
    return null;
  }

  function makeApi() {
    return {
      GetDocument: function () {
        return mockDoc;
      },
      GetByInternalId: function (id) {
        return findById(mockDoc.elements, id);
      },
      HexColor: function (value) {
        return { hex: value };
      },
      CreateMath: function (latex, format) {
        if (/\\invalid/.test(latex)) {
          throw new Error("Invalid LaTeX");
        }
        return { GetClassType: function () { return "math"; }, latex: latex, format: format };
      },
      CreateParagraph: function () {
        var paragraph = makeParagraph("");
        paragraph.AddElement = function (element) {
          if (element && element.GetClassType && element.GetClassType() === "math") {
            mockDoc.math.push({
              latex: element.latex,
              format: element.format,
              paragraph: paragraph
            });
            paragraph.text += "⟨equação⟩";
            return true;
          }
          return false;
        };
        return paragraph;
      }
    };
  }

  function callCommand(fn, isClose, isCalc, callback) {
    window.setTimeout(function () {
      var result;
      try {
        window.Api = makeApi();
        result = fn();
      } catch (error) {
        result = { __error: error && error.message ? error.message : String(error) };
      }
      if (typeof callback === "function") {
        callback(result);
      }
    }, 90);
  }

  window.Api = makeApi();

  var listeners = Object.create(null);

  function emit(name, data) {
    var handlers = (listeners[name] || []).slice();
    handlers.forEach(function (handler) {
      try {
        handler(data);
      } catch (error) {
        console.error(error);
      }
    });
    var legacy = plugin["event_" + name];
    if (typeof legacy === "function") {
      try {
        legacy(data);
      } catch (error) {
        console.error(error);
      }
    }
  }

  var plugin = {
    info: { lang: lang },
    theme: null,
    callCommand: callCommand,
    attachEditorEvent: function (name, handler) {
      if (!listeners[name]) {
        listeners[name] = [];
      }
      listeners[name].push(handler);
    },
    detachEditorEvent: function (name, handler) {
      if (!listeners[name]) {
        return;
      }
      listeners[name] = listeners[name].filter(function (item) {
        return item !== handler;
      });
    },
    onThemeChangedBase: function () {},
    tr: function (text) {
      return text;
    },
    button: function () {},
    init: null
  };

  window.Asc = {
    scope: {},
    plugin: plugin
  };

  // The panel registers Asc.plugin.init on DOMContentLoaded.
  var attempts = 0;
  function tryInit() {
    attempts += 1;
    if (typeof plugin.init === "function") {
      plugin.init();
      window.setTimeout(function () {
        emit("onDocumentContentReady");
      }, 60);
      return;
    }
    if (attempts < 100) {
      window.setTimeout(tryInit, 50);
    }
  }

  window.addEventListener("load", function () {
    window.setTimeout(tryInit, 0);
  });

  window.__rubberHarness = {
    document: mockDoc,
    reset: reset,
    emit: emit,
    appendParagraph: function (text) {
      var paragraph = makeParagraph(text);
      mockDoc.elements.push(paragraph);
      return paragraph;
    },
    setSelection: function (start, end) {
      var paragraph = mockDoc.elements[0];
      mockDoc.selection = { paragraph: paragraph, start: start, end: end };
    }
  };
})(window);
