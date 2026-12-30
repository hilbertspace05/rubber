# rubber para ONLYOFFICE

LaTeX escrito no documento vira **equação nativa editável** — sem abrir painel, sem ativar plugin.

O repositório gera **duas versões**:

| Versão | Tipo | Como funciona |
| --- | --- | --- |
| **Automática** (`dist/rubber-auto.plugin`) — recomendada | plugin de sistema (`type: "system"`) | inicia junto com o editor, converte as fórmulas ao abrir o documento e a cada parágrafo digitado/colado. Não aparece em Plugins e não precisa ser ativada. |
| **Painel** (`dist/rubber-panel.plugin`) | painel lateral | conversão manual, pré-visualização (KaTeX), análise do documento e estilo do código LaTeX. |

> Instale **apenas uma** das versões. A automática roda sempre; se você instalar as duas, o painel não terá fórmulas para mostrar.

![rubber](resources/store/screenshots/screen_1.png)

## O que a versão automática faz

- Na abertura do documento, encontra toda a notação LaTeX e a substitui por equações do ONLYOFFICE.
- Enquanto você edita, converte o parágrafo assim que a fórmula fica completa (`$...$`, `$$...$$`, `\(...\)`, `\[...\]`, ambientes).
- Pode colar um bloco inteiro: as fórmulas são convertidas depois do colar.
- Ignora valores em dinheiro (`$5 e $6`, `R$ 5,00`) e `\$` escapado.
- Usa uma única chamada por lote e cria um ponto de desfazer — `Ctrl+Z` reverte a conversão.

Ela **não tem interface**: é um plugin de sistema, iniciado pelo próprio ONLYOFFICE (o mesmo mecanismo do buffbuff). Por isso também não pode ser desativada pelo menu; para remover, apague a pasta (veja abaixo).

## Requisitos

- ONLYOFFICE **8.2+** (método `AddMathEquation`; usa `onParagraphText` quando disponível).
- Editor de **documentos** (Word). Planilhas, apresentações e PDF não são suportados.

## Instalação

### Opção 1 — arquivo `.plugin` (Desktop Editors)

1. Gere os pacotes: `npm run pack`
2. **Plugins → Gerenciador de plugins → Instalar plugin manualmente**
3. Escolha `dist/rubber-auto.plugin` (ou o do painel).

### Opção 2 — pasta de plugins (funciona no Desktop e no Flatpak)

Copie o conteúdo do pacote para a pasta `sdkjs-plugins`, usando o GUID como nome da pasta:

| Sistema | Caminho |
| --- | --- |
| Linux | `~/.local/share/onlyoffice/desktopeditors/data/sdkjs-plugins/{3F7B9E52-1C4D-4A86-A0E3-9D5B2C7F1A64}` |
| Windows | `%LOCALAPPDATA%\ONLYOFFICE\DesktopEditors\data\sdkjs-plugins\{3F7B9E52-1C4D-4A86-A0E3-9D5B2C7F1A64}` |
| macOS | `~/Library/Application Support/asc.onlyoffice.ONLYOFFICE/data/sdkjs-plugins/{3F7B9E52-1C4D-4A86-A0E3-9D5B2C7F1A64}` |
| Flatpak | `~/.var/app/org.onlyoffice.desktopeditors/data/onlyoffice/desktopeditors/data/sdkjs-plugins/{3F7B9E52-1C4D-4A86-A0E3-9D5B2C7F1A64}` |

Para o painel, o GUID é `{8A1F4C2E-6B7D-4E93-A5C1-2D9F0B3E6A47}`.

Reinicie o ONLYOFFICE. A versão automática **não aparece** na aba Plugins — ela já está rodando. Abra um documento com fórmulas para ver.

### ONLYOFFICE Docs (servidor)

Monte a pasta em `sdkjs-plugins` do Document Server:

```yaml
services:
  documentserver:
    image: onlyoffice/documentserver
    volumes:
      - ./rubber-auto:/var/www/onlyoffice/documentserver/sdkjs-plugins/{3F7B9E52-1C4D-4A86-A0E3-9D5B2C7F1A64}:ro
```

Reinicie o container. Em instalações HTTPS, a conversão funciona normalmente (não há chamadas para `127.0.0.1`).

### Uso offline

O SDK de plugins é carregado do CDN oficial em `scripts/sdk-loader.js`. Para funcionar sem internet, baixe

```
https://onlyoffice.github.io/sdkjs-plugins/v1/plugins.js
```

para `scripts/plugins.js` e troque a URL no loader por `scripts/plugins.js`.

## Delimitadores e heurísticas

| Delimitador | Resultado |
| --- | --- |
| `$...$` | equação em linha |
| `$$...$$` | equação em bloco |
| `\(...\)` | equação em linha |
| `\[...\]` | equação em bloco |
| `\begin{equation}` … `\end{equation}` | equação em bloco |
| `\begin{align}`, `gather`, `multline`, `eqnarray` (e `*`) | equação em bloco |

Para `$...$` valem regras anti-moeda:

- sem espaço logo depois da abertura nem antes do fechamento;
- o fechamento não pode ser seguido de dígito;
- o conteúdo precisa parecer matemática (letra, `\`, `^`, `_`, `=`, operador…).

## Como funciona (versão automática)

```
ONLYOFFICE inicia o plugin de sistema
        │  onDocumentContentReady  →  varre o documento e converte tudo
        │  onParagraphText         →  converte só o parágrafo alterado (450 ms)
        ▼
Asc.plugin.callCommand  (Office API)
        │  Api.GetByInternalId(paragraphId)
        │  paragraph.Search("$x$") → range.Select()
        │  ApiDocument.AddMathEquation("x", "latex")
        ▼
equação nativa, com um ponto de desfazer
```

- Se o editor não emitir `onParagraphText` (versões antigas), o plugin cai para `onTargetPositionChanged` com varredura completa.
- Mais de 3 parágrafos pendentes (colar em massa) viram uma única varredura.
- Cada conversão confere o texto antes de aplicar e nunca grava no arquivo.

Os tempos e os delimitadores ficam no topo de `scripts/auto.js` (`OPTIONS`, `PARAGRAPH_DEBOUNCE`, `COOLDOWN`). Para pausar a conversão na abertura, comente a chamada `scheduleFull(400, "ready")` em `onReady`.

## Painel (opcional)

- **Inserir** — editor com prévia KaTeX, modos em linha/bloco e `Ctrl+Enter`.
- **Documento** — analisa, lista as fórmulas com miniatura, permite desmarcar falsos positivos e converter tudo ou a seleção.
- **Estilo** — mantém o código no texto e aplica fonte, tamanho, cor e realce.

O painel abre em **Plugins → rubber**.

## Limitações

- A conversão usa o interpretador LaTeX do próprio ONLYOFFICE. Pacotes específicos (`siunitx`, TikZ, `\ce`…) podem não ser reconhecidos.
- Ambientes `align`/`gather` são enviados sem as tabulações `&`; se o editor recusar, o ambiente original é tentado como alternativa.
- Caixas de texto, notas de rodapé, cabeçalhos e rodapés não são percorridos.
- Fórmulas em **documentos somente leitura** não são convertidas (a API de edição falha e o plugin ignora).
- A abertura de um documento com fórmulas já o marca como modificado (a conversão é uma edição). Use `Ctrl+Z` para voltar.

## Desenvolvimento

```bash
npm test          # parser + comandos com um documento falso (node:test)
npm run serve     # http://localhost:8765
```

- Versão automática no harness: `http://localhost:8765/index.html?harness=1` (sem interface; inspecione `window.__rubberHarness.document.GetText()` no console).
- Painel no harness: `http://localhost:8765/panel/index.html?harness=1`.

```bash
npm i -D playwright && npx playwright install chromium
npm run e2e        # testa a versão automática e o painel no navegador

npm run icons      # regenera os ícones a partir de resources/icon.svg
npm run screenshot # regenera a captura do painel (requer Playwright + servidor)
npm run pack       # gera os dois pacotes em dist/
```

### Estrutura

```
config.json               plugin automático (system)
index.html                página invisível do automático
scripts/
  sdk-loader.js           carrega o SDK oficial (ou o mock no harness)
  latex.js                detecção de LaTeX (parser puro)
  doc.js                  comandos executados dentro do editor
  auto.js                 modo automático (eventos + conversão)
panel/
  config.json             plugin do painel
  index.html              interface do painel
  ...
scripts/panel.js          lógica do painel
scripts/i18n.js           textos pt-BR / en / es
styles/panel.css          estilos do painel (claro/escuro)
vendor/katex/             KaTeX 0.19.5 (pré-visualização)
resources/                ícones e capturas
dev/                      harness, e2e e gerador de captura
test/                     testes unitários
```

## Créditos

- [KaTeX](https://katex.org/) 0.19.5 (MIT) — licença em `vendor/katex/LICENSE`.
- SDK de plugins do ONLYOFFICE, carregado do CDN oficial.
- Ícones e interface originais.
