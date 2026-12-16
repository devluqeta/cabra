# Notificações e alertas — Cabra 3.3

## Categorias

| Categoria | Ícone | Tom | Exemplos |
| --- | --- | --- | --- |
| `success` | CircleCheck | verde | provedor reconectado, operação concluída |
| `info` | Info | cinza/neutro | informação de contexto, limite observado |
| `warning` | TriangleAlert | âmbar | conexão interrompida, atenção de cota |
| `error` | CircleAlert | vermelho de estado | cota esgotada, credencial recusada, falha de sincronização |

As categorias vêm do campo real `severity` do alerta. O histórico é persistente em
SQLite e sobrevive a reinícios.

## Interface

- **Toasts**: canto inferior direito, ícone e cor por categoria, ação “Ver origem”
  (navega para a tela relacionada) e botão de fechar. Erros ficam mais tempo visíveis.
- **Histórico**: tela **Alertas** com contadores por categoria, filtros por categoria e
  por fonte, “marcar como lido”, “marcar todos como lidos” e limpeza com confirmação.
- **Origem**: cada alerta aponta para a tela real que o originou
  (`/providers/:id`, `/providers/:id#quotas`, `/settings#credenciais`,
  `/diagnostics`, `/settings` ou `/alerts`). Alerta sem tela de origem não inventa rota.
- **Badges**: o contador de não lidos usa tom de atenção, não o vermelho de marca.

## Deduplicação

Cada alerta tem uma `occurrenceKey` com restrição `UNIQUE` no banco. A inserção é
`INSERT OR IGNORE`, portanto a mesma ocorrência nunca é duplicada.

- **Cotas**: `provider | limite | patamar | período de reset`.
- **Desconexão de provedor**: uma vez por episódio real. Um estado desconectado
  contínuo **não** gera um alerta por hora. A reconexão fecha o episódio e gera um
  alerta de sucesso; uma nova queda abre a geração seguinte.
- **Credencial inválida**: no máximo uma por provedor por dia.
- **Falha de sincronização**: no máximo uma por escopo por dia (evita spam horário).
- **Toasts**: deduplicados pela mesma `dedupKey`; um toast existente é atualizado em vez
  de empilhado.

## Privacidade

Notificações nativas do Windows só são enviadas quando a opção está ativa e o
aplicativo está em execução. Nenhum conteúdo de conversa, prompt ou segredo é incluído.

## Testes

`tests/alerts.test.ts` cobre patamares, categorias, geração de desconexão/reconexão e
deduplicação diária de sincronização. `tests/semantics.test.ts` cobre categorias, fontes
e caminhos de navegação.
