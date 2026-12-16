# Cores de estado — Cabra 3.3

A identidade **RED NEON** continua sendo preto, branco e vermelho. Cores semânticas
são um segundo sistema, independente da marca, usado **somente** para comunicar
estado observado. Elas nunca são decoração e nunca substituem ícone + texto.

## Tokens

| Token | Claro | Escuro | Uso |
| --- | --- | --- | --- |
| `success` | `#15803D` | `#4ADE80` | conectado, saudável, íntegro, sucesso |
| `warning` | `#B45309` | `#FBBF24` | conectando, reconectando, verificando, atenção |
| `warning-fill` | `#D97706` | `#F59E0B` | preenchimento de barras em atenção |
| `danger` | `#B91C1C` | `#FF7A93` | desconectado, erro, crítico |
| `clay-fill` | `#DC2626` | `#FF5269` | preenchimento de barras críticas |
| `info` | `#6B7280` | `#B8B8B8` | informação neutra / observado |
| `accent` | `#E5092F` | `#FF1738` | **marca**: ação, destaque, item ativo |

## Regra de decisão

1. **Conectado/saudável** → verde.
2. **Conectando/reconectando/verificando/atenção** → âmbar.
3. **Desconectado/erro/crítico/esgotado** → vermelho de estado.
4. **Pausado/desativado/desconhecido/sem dado** → cinza.
5. **Ação, navegação ativa, marca** → vermelho da marca.

> O vermelho da marca **nunca** representa um estado saudável ou conectado.
> O vermelho de estado (`danger`/`clay-fill`) é um token separado.

## Onde vive

- Tokens CSS: `src/renderer/styles.css`.
- Seletores e metadados: `src/shared/semantics.ts`
  (`connectionView`, `eventStreamView`, `providerConnectionTone`, `quotaStateTone`,
  `AGENT_STATE_META`, `ALERT_CATEGORY_META`, `RELIABILITY_TONE`).
- Classes utilitárias: `src/renderer/lib/tone.ts`.
- Componentes: `StatusDot`, `StateBadge`, `ReliabilityBadge` em
  `src/renderer/components/common/status.tsx`.

## Acessibilidade

- Todo estado tem rótulo textual; a cor é reforço, não o único canal.
- Contraste AA nos dois temas.
- Toasts usam `role="status"`; erros usam `role="alert"`.
- Testes garantem que componentes não voltem a usar vermelho para “conectado”.
