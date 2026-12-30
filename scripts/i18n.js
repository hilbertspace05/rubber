/*
 * rubber — tiny i18n layer (pt-BR, en, es).
 */
(function (root) {
  "use strict";

  var dictionaries = {
    "pt-BR": {
      "app.name": "rubber",
      "app.tagline": "Notação LaTeX no ONLYOFFICE",

      "tab.insert": "Inserir",
      "tab.document": "Documento",
      "tab.style": "Estilo",

      "insert.label": "Expressão LaTeX",
      "insert.modeLabel": "Modo da equação",
      "insert.modeInline": "Em linha",
      "insert.modeDisplay": "Bloco",
      "insert.preview": "Pré-visualização",
      "insert.previewOk": "válido",
      "insert.previewError": "revisar",
      "insert.previewEmpty": "A pré-visualização aparece aqui.",
      "insert.insert": "Inserir no documento",
      "insert.useSelection": "Usar seleção",
      "insert.clear": "Limpar",
      "insert.samples": "Exemplos",
      "sample.quadratic": "Quadrática",
      "sample.integral": "Integral",
      "sample.series": "Série",
      "sample.matrix": "Matriz",
      "insert.empty": "Escreva uma expressão LaTeX antes de inserir.",
      "insert.ok": "Equação inserida no documento.",
      "insert.fail": "Não foi possível inserir a equação.",
      "insert.noSelection": "Nenhum texto selecionado no documento.",
      "insert.selectionLoaded": "Seleção carregada no editor.",
      "insert.tip": "Dica: Ctrl+Enter insere a equação sem sair do campo.",

      "doc.title": "Converter em equações",
      "doc.lead": "Detecta a notação LaTeX escrita no texto e substitui por equações nativas, editáveis.",
      "doc.delimiters": "Delimitadores reconhecidos",
      "doc.inlineDollarHint": "em linha",
      "doc.displayDollarHint": "em bloco",
      "doc.envHint": "equation, align, gather…",
      "doc.analyze": "Analisar documento",
      "doc.convert": "Converter tudo",
      "doc.convertSelection": "Converter seleção",
      "doc.summary": "{count} fórmulas em {paragraphs} parágrafos",
      "doc.analyzePrompt": "Analise o documento para ver as fórmulas encontradas.",
      "doc.nothing": "Nenhuma notação LaTeX encontrada.",
      "doc.nothingSelected": "Nenhuma fórmula selecionada.",
      "doc.nothingHint": "Escreva fórmulas como $E = mc^2$ ou $$\\int_0^1 x\\,dx$$ no texto.",
      "doc.analyzed": "Análise concluída: {count} fórmulas encontradas.",
      "doc.converting": "Convertendo em equações…",
      "doc.converted": "{count} equações convertidas.",
      "doc.failed": "{count} não puderam ser convertidas.",
      "doc.nothingConverted": "Nenhuma equação foi convertida.",
      "doc.allConverted": "Todas as fórmulas foram convertidas.",
      "doc.allConvertedHint": "Continue escrevendo novas fórmulas e converta quando quiser.",
      "doc.selectedOk": "Seleção convertida em equação.",
      "doc.selectionWarn": "Selecione um trecho de LaTeX no documento.",
      "doc.truncated": "Documento muito grande: parte dele não foi analisada.",
      "doc.undo": "Ctrl+Z (Cmd+Z no macOS) desfaz toda a conversão de uma vez.",
      "doc.analyzing": "Analisando o documento…",
      "doc.checkHint": "Desmarque uma fórmula para mantê-la como texto.",
      "doc.helpTitle": "Como funciona",
      "doc.helpBody": "Fórmulas entre <code>$...$</code>, <code>$$...$$</code>, <code>\\(...\\)</code>, <code>\\[...\\]</code> ou dentro de ambientes como <code>\\begin{equation}</code> são convertidas em equações nativas do ONLYOFFICE, editáveis e com a tipografia do editor. Valores em dinheiro como <code>$5 e $6</code> são ignorados. Requer ONLYOFFICE 8.2 ou superior.",
      "doc.tagInline": "em linha",
      "doc.tagDisplay": "bloco",

      "style.title": "Aparência do código LaTeX",
      "style.lead": "Mantém a notação no texto e aplica a ela um visual de código LaTeX — sem converter em equação.",
      "style.font": "Fonte",
      "style.size": "Tamanho",
      "style.color": "Cor do texto",
      "style.highlight": "Realce",
      "style.keep": "Manter",
      "style.none": "Nenhum",
      "style.hlLightGray": "Cinza claro",
      "style.hlYellow": "Amarelo",
      "style.hlCyan": "Ciano",
      "style.hlGreen": "Verde",
      "style.hlMagenta": "Magenta",
      "style.apply": "Estilizar código LaTeX",
      "style.hint": "O texto não é alterado; o estilo é aplicado à notação detectada. Ctrl+Z desfaz.",
      "style.applied": "{count} trechos estilizados.",
      "style.previewNote": "Prévia do código",

      "status.ready": "Pronto.",
      "status.offline": "SDK do ONLYOFFICE não carregado. Abra o plugin dentro do editor de documentos.",
      "error.command": "Falha ao executar o comando.",
      "error.timeout": "Tempo esgotado. Tente novamente.",
      "error.sdk": "SDK do ONLYOFFICE indisponível."
    },

    en: {
      "app.name": "rubber",
      "app.tagline": "LaTeX notation in ONLYOFFICE",

      "tab.insert": "Insert",
      "tab.document": "Document",
      "tab.style": "Style",

      "insert.label": "LaTeX expression",
      "insert.modeLabel": "Equation mode",
      "insert.modeInline": "Inline",
      "insert.modeDisplay": "Display",
      "insert.preview": "Preview",
      "insert.previewOk": "valid",
      "insert.previewError": "check",
      "insert.previewEmpty": "The preview appears here.",
      "insert.insert": "Insert into document",
      "insert.useSelection": "Use selection",
      "insert.clear": "Clear",
      "insert.samples": "Examples",
      "sample.quadratic": "Quadratic",
      "sample.integral": "Integral",
      "sample.series": "Series",
      "sample.matrix": "Matrix",
      "insert.empty": "Type a LaTeX expression before inserting.",
      "insert.ok": "Equation inserted into the document.",
      "insert.fail": "The equation could not be inserted.",
      "insert.noSelection": "No text selected in the document.",
      "insert.selectionLoaded": "Selection loaded into the editor.",
      "insert.tip": "Tip: Ctrl+Enter inserts the equation without leaving the field.",

      "doc.title": "Convert to equations",
      "doc.lead": "Finds LaTeX written in the text and replaces it with native, editable equations.",
      "doc.delimiters": "Recognised delimiters",
      "doc.inlineDollarHint": "inline",
      "doc.displayDollarHint": "display",
      "doc.envHint": "equation, align, gather…",
      "doc.analyze": "Analyse document",
      "doc.convert": "Convert all",
      "doc.convertSelection": "Convert selection",
      "doc.summary": "{count} formulas in {paragraphs} paragraphs",
      "doc.analyzePrompt": "Analyse the document to see the formulas found.",
      "doc.nothing": "No LaTeX notation found.",
      "doc.nothingSelected": "No formula selected.",
      "doc.nothingHint": "Write formulas such as $E = mc^2$ or $$\\int_0^1 x\\,dx$$ in the text.",
      "doc.analyzed": "Analysis finished: {count} formulas found.",
      "doc.converting": "Converting into equations…",
      "doc.converted": "{count} equations converted.",
      "doc.failed": "{count} could not be converted.",
      "doc.nothingConverted": "No equation was converted.",
      "doc.allConverted": "All formulas were converted.",
      "doc.allConvertedHint": "Keep writing new formulas and convert them whenever you like.",
      "doc.selectedOk": "Selection converted into an equation.",
      "doc.selectionWarn": "Select a piece of LaTeX in the document.",
      "doc.truncated": "The document is very large: part of it was not analysed.",
      "doc.undo": "Ctrl+Z (Cmd+Z on macOS) undoes the whole conversion at once.",
      "doc.analyzing": "Analysing the document…",
      "doc.checkHint": "Uncheck a formula to keep it as text.",
      "doc.helpTitle": "How it works",
      "doc.helpBody": "Formulas wrapped in <code>$...$</code>, <code>$$...$$</code>, <code>\\(...\\)</code>, <code>\\[...\\]</code> or inside environments such as <code>\\begin{equation}</code> become native ONLYOFFICE equations, editable and typeset by the editor. Money amounts such as <code>$5 and $6</code> are ignored. Requires ONLYOFFICE 8.2 or later.",
      "doc.tagInline": "inline",
      "doc.tagDisplay": "display",

      "style.title": "LaTeX source look",
      "style.lead": "Keeps the notation in the text and gives it a LaTeX source look — without converting it to an equation.",
      "style.font": "Font",
      "style.size": "Size",
      "style.color": "Text colour",
      "style.highlight": "Highlight",
      "style.keep": "Keep",
      "style.none": "None",
      "style.hlLightGray": "Light gray",
      "style.hlYellow": "Yellow",
      "style.hlCyan": "Cyan",
      "style.hlGreen": "Green",
      "style.hlMagenta": "Magenta",
      "style.apply": "Style LaTeX source",
      "style.hint": "The text is not changed; the style is applied to the notation found. Ctrl+Z undoes it.",
      "style.applied": "{count} spans styled.",
      "style.previewNote": "Source preview",

      "status.ready": "Ready.",
      "status.offline": "ONLYOFFICE SDK not loaded. Open the plugin inside the document editor.",
      "error.command": "The command failed.",
      "error.timeout": "Timed out. Please try again.",
      "error.sdk": "ONLYOFFICE SDK unavailable."
    },

    es: {
      "app.name": "rubber",
      "app.tagline": "Notación LaTeX en ONLYOFFICE",

      "tab.insert": "Insertar",
      "tab.document": "Documento",
      "tab.style": "Estilo",

      "insert.label": "Expresión LaTeX",
      "insert.modeLabel": "Modo de la ecuación",
      "insert.modeInline": "En línea",
      "insert.modeDisplay": "Bloque",
      "insert.preview": "Vista previa",
      "insert.previewOk": "válido",
      "insert.previewError": "revisar",
      "insert.previewEmpty": "La vista previa aparece aquí.",
      "insert.insert": "Insertar en el documento",
      "insert.useSelection": "Usar selección",
      "insert.clear": "Limpiar",
      "insert.samples": "Ejemplos",
      "sample.quadratic": "Cuadrática",
      "sample.integral": "Integral",
      "sample.series": "Serie",
      "sample.matrix": "Matriz",
      "insert.empty": "Escribe una expresión LaTeX antes de insertar.",
      "insert.ok": "Ecuación insertada en el documento.",
      "insert.fail": "No se pudo insertar la ecuación.",
      "insert.noSelection": "No hay texto seleccionado en el documento.",
      "insert.selectionLoaded": "Selección cargada en el editor.",
      "insert.tip": "Consejo: Ctrl+Enter inserta la ecuación sin salir del campo.",

      "doc.title": "Convertir en ecuaciones",
      "doc.lead": "Detecta la notación LaTeX escrita en el texto y la sustituye por ecuaciones nativas y editables.",
      "doc.delimiters": "Delimitadores reconocidos",
      "doc.inlineDollarHint": "en línea",
      "doc.displayDollarHint": "en bloque",
      "doc.envHint": "equation, align, gather…",
      "doc.analyze": "Analizar documento",
      "doc.convert": "Convertir todo",
      "doc.convertSelection": "Convertir selección",
      "doc.summary": "{count} fórmulas en {paragraphs} párrafos",
      "doc.analyzePrompt": "Analiza el documento para ver las fórmulas encontradas.",
      "doc.nothing": "No se encontró notación LaTeX.",
      "doc.nothingSelected": "Ninguna fórmula seleccionada.",
      "doc.nothingHint": "Escribe fórmulas como $E = mc^2$ o $$\\int_0^1 x\\,dx$$ en el texto.",
      "doc.analyzed": "Análisis terminado: {count} fórmulas encontradas.",
      "doc.converting": "Convirtiendo en ecuaciones…",
      "doc.converted": "{count} ecuaciones convertidas.",
      "doc.failed": "{count} no se pudieron convertir.",
      "doc.nothingConverted": "No se convirtió ninguna ecuación.",
      "doc.allConverted": "Todas las fórmulas se convirtieron.",
      "doc.allConvertedHint": "Sigue escribiendo nuevas fórmulas y conviértelas cuando quieras.",
      "doc.selectedOk": "Selección convertida en ecuación.",
      "doc.selectionWarn": "Selecciona un fragmento de LaTeX en el documento.",
      "doc.truncated": "El documento es muy grande: parte de él no se analizó.",
      "doc.undo": "Ctrl+Z (Cmd+Z en macOS) deshace toda la conversión de una vez.",
      "doc.analyzing": "Analizando el documento…",
      "doc.checkHint": "Desmarca una fórmula para dejarla como texto.",
      "doc.helpTitle": "Cómo funciona",
      "doc.helpBody": "Las fórmulas entre <code>$...$</code>, <code>$$...$$</code>, <code>\\(...\\)</code>, <code>\\[...\\]</code> o dentro de entornos como <code>\\begin{equation}</code> se convierten en ecuaciones nativas de ONLYOFFICE, editables y con la tipografía del editor. Los importes como <code>$5 y $6</code> se ignoran. Requiere ONLYOFFICE 8.2 o superior.",
      "doc.tagInline": "en línea",
      "doc.tagDisplay": "bloque",

      "style.title": "Aspecto del código LaTeX",
      "style.lead": "Mantiene la notación en el texto y le aplica un aspecto de código LaTeX, sin convertirla en ecuación.",
      "style.font": "Fuente",
      "style.size": "Tamaño",
      "style.color": "Color del texto",
      "style.highlight": "Resaltado",
      "style.keep": "Mantener",
      "style.none": "Ninguno",
      "style.hlLightGray": "Gris claro",
      "style.hlYellow": "Amarillo",
      "style.hlCyan": "Cian",
      "style.hlGreen": "Verde",
      "style.hlMagenta": "Magenta",
      "style.apply": "Aplicar estilo al código",
      "style.hint": "El texto no cambia; el estilo se aplica a la notación detectada. Ctrl+Z lo deshace.",
      "style.applied": "{count} fragmentos con estilo.",
      "style.previewNote": "Vista previa del código",

      "status.ready": "Listo.",
      "status.offline": "SDK de ONLYOFFICE no cargado. Abre el plugin dentro del editor de documentos.",
      "error.command": "Error al ejecutar el comando.",
      "error.timeout": "Se agotó el tiempo. Inténtalo de nuevo.",
      "error.sdk": "SDK de ONLYOFFICE no disponible."
    }
  };

  var current = "en";

  function normalize(lang) {
    var value = String(lang || "").toLowerCase().replace(/_/g, "-");
    if (value.indexOf("pt") === 0) {
      return "pt-BR";
    }
    if (value.indexOf("es") === 0) {
      return "es";
    }
    if (value.indexOf("en") === 0) {
      return "en";
    }
    return "";
  }

  function set(lang) {
    var normalized = normalize(lang);
    current = dictionaries[normalized] ? normalized : "en";
    return current;
  }

  function detect() {
    var candidates = [];
    try {
      if (root.Asc && root.Asc.plugin && root.Asc.plugin.info && root.Asc.plugin.info.lang) {
        candidates.push(root.Asc.plugin.info.lang);
      }
    } catch (e) {
      /* ignore */
    }
    if (root.navigator) {
      if (root.navigator.languages) {
        candidates = candidates.concat(root.navigator.languages);
      }
      if (root.navigator.language) {
        candidates.push(root.navigator.language);
      }
    }
    for (var i = 0; i < candidates.length; i += 1) {
      var normalized = normalize(candidates[i]);
      if (normalized && dictionaries[normalized]) {
        return set(normalized);
      }
    }
    return set("en");
  }

  function t(key, vars) {
    var dictionary = dictionaries[current] || dictionaries.en;
    var value = dictionary[key];
    if (value === undefined) {
      value = dictionaries.en[key];
    }
    if (value === undefined) {
      return key;
    }
    if (vars) {
      Object.keys(vars).forEach(function (name) {
        value = value.split("{" + name + "}").join(String(vars[name]));
      });
    }
    return value;
  }

  root.LatexI18N = {
    dictionaries: dictionaries,
    set: set,
    detect: detect,
    t: t,
    get lang() {
      return current;
    }
  };
})(typeof self !== "undefined" ? self : this);
