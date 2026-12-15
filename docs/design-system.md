# Cabra — Design System (referência)

Este documento é um resumo. A **fonte oficial de verdade** é o
[`DESIGN.md`](../DESIGN.md) na raiz do repositório, e a **demonstração viva** é a tela
**Design System** dentro do aplicativo (`/#/design`).

## Onde está cada coisa

| Assunto | Arquivo |
| --- | --- |
| Regras, paleta, componentes, temas | [`DESIGN.md`](../DESIGN.md) |
| Tokens e utilitários de superfície | [`src/renderer/styles.css`](../src/renderer/styles.css) |
| Componentes base | [`src/renderer/components/ui`](../src/renderer/components/ui) |
| Marca, ícone e logos | [`src/renderer/components/brand`](../src/renderer/components/brand) |
| Tema claro/escuro/automático | [`src/renderer/themes`](../src/renderer/themes) |
| Ícones oficiais do app | [`scripts/make-icons.mjs`](../scripts/make-icons.mjs) |

## Resumo

- **Estilo "adesivo":** contorno de 2 px, cantos de 12 px, cores chapadas. Sem sombras,
  gradientes, vidro ou `blur`.
- **Paleta brasileira equilibrada:** verde `#00A859`/`#58CC02`, amarelo `#FFD400`,
  azul `#0064D0`/`#1CB0F6`, branco `#FFFFFF`/papel `#F6F4EE` e vermelho-terroso `#B85E46`.
- **Tipografia:** Nunito — 800 títulos, 700 subtítulos/botões, 500 corpo, números tabulares.
- **Temas:** dois conjuntos de tokens semânticos (não é inversão) + modo automático
  persistido em `cabra.theme`.
- **Marca:** o ícone oficial (`build/icon-source.png`) é a identidade única do aplicativo;
  `npm run icons` gera `.ico`, PNGs, bandeja e a marca em uso na interface.

## Validação

Antes de publicar qualquer alteração visual, abra a tela **Design System** e confira os
componentes nos **dois temas**. Rode também `npm run screenshots` para a auditoria visual.
