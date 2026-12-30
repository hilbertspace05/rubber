# Changelog

## 2.0.1

- **Fórmulas convertidas sem texto literal.** O importador de LaTeX do ONLYOFFICE não conhece `\dfrac`, `\tfrac`, `\qquad`, `\boxed`, `\checkmark`, `\xrightarrow`, `\bigg…` nem `\displaystyle`; esses comandos apareciam dentro da equação como texto. Eles agora são reescritos para a forma equivalente aceita pelo editor (`\frac`, `\quad\quad`, `\rect`, `✓`, `\overset`, `\underset`, espaços nativos).
- Ambientes `align`, `align*`, `gather`, `multline`, `eqnarray` e variantes são enviados como `aligned`/`gathered`, preservando o alinhamento (antes o corpo multilinha virava texto).
- `\middle`, `\stackrel`, `\%`, `\&`, `\#`, `\$`, espaçamentos (`\,`, `\;`, `\:`, `\!`, `\enspace`, `\thinspace`) e metadados (`\label`, `\tag`, `\hspace`, `\vspace`, `\hline`, `\cline`) também são normalizados.
- Novos testes de regressão para a normalização e para as fórmulas do documento de exemplo.

## 2.0.0

- **Novo modo automático** (`dist/rubber-auto.plugin`): plugin de sistema que inicia com o editor, converte as fórmulas ao abrir o documento e a cada parágrafo digitado ou colado. Sem painel e sem ativação.
- Conversão por parágrafo com `onParagraphText` (com fallback para `onTargetPositionChanged`).
- Lotes grandes (colar em massa) viram uma única varredura.
- O painel virou um pacote separado e opcional (`dist/rubber-panel.plugin`).
- Comandos do documento aceitam parágrafo por ID interno (`Api.GetByInternalId`), além do casamento por texto.
- Testes de ponta a ponta no navegador com o SDK falso (`npm run e2e`).

### 1.0.0

- Primeira versão (painel).
- Converte `$...$`, `$$...$$`, `\(...\)`, `\[...\]` e ambientes (`equation`, `align`, `gather`, `multline`, `eqnarray` e variantes) em equações nativas do ONLYOFFICE.
- Análise do documento com lista de fórmulas, pré-visualização e exclusão de falsos positivos.
- Conversão em lote e da seleção, com um único ponto de desfazer.
- Inserção com pré-visualização (KaTeX) e `Ctrl+Enter`.
- Modo de estilo do código LaTeX (fonte, tamanho, cor e realce).
- Suporte a tabelas e controles de conteúdo.
- Tema claro/escuro e interface em português, inglês e espanhol.
