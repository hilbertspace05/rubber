# Changelog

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
