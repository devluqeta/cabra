# Agent Workspace — Cabra 3.3

O Agent Workspace mostra **somente** registros observados no OpenCode. Ele distingue
três entidades reais e não transforma uma sessão em agente por heurística de modelo ou
título.

## Entidades

| Entidade | Evidência exigida | Rótulo |
| --- | --- | --- |
| `agent` | `agentID` informado pelo OpenCode, sem `parentID` | nome do agente |
| `subagent` | `parentID` informado pelo OpenCode | “Subagente” + evidência |
| `session` | sessão/tarefa sem `agentID` | “Sessão” + “Agente não identificado” |

Quando não há evidência suficiente, o cartão exibe **“Agente não identificado”**, com
uma explicação curta no tooltip (`roleEvidence`). Nenhum papel é inventado a partir de
nome de modelo, título ou histórico.

## Reconciliação e deduplicação

- Identidade estável: `id = "session:" + sessionID`.
- Sessões ativas vêm de `/api/session/active`; o histórico vem do SQLite local.
- Uma sessão ativa **substitui** a linha histórica da mesma sessão — nunca aparece
  duas vezes.
- A página também aplica uma deduplicação defensiva por `node.id` antes de renderizar.
- Atualizações do SSE/refetch atualizam o cartão existente; não criam um novo.

## Contagens

- `active`: sessões em execução.
- `idle`: sessões ativas aguardando, sem contar as mesmas sessões como concluídas.
- `completed`: nós de histórico concluídos.
- `failed` / `interrupted`: estados observados por sessão.
- `total`: todos os nós distintos.

A soma das categorias é igual a `total`; não há contagem dupla de `done` em `idle`.

## Visualizações

Escritório, quadro Kanban, lista e linha do tempo usam os mesmos nós e o mesmo
`AGENT_STATE_META`. Estados de agente usam os tons semânticos de
[status-colors.md](status-colors.md) — nunca vermelho da marca para “trabalhando”.

## Integrações

O painel de integrações declara explicitamente o que está disponível:

- OpenCode Desktop: disponível quando há cliente real; cobertura total.
- Outros clientes compatíveis: sem telemetria nesta versão.
- Agentes externos/ferramentas: sem telemetria nesta versão.

Nenhuma integração fictícia é exibida.

## Testes

`tests/workspace.test.ts` cobre identidade por `agentID`/`parentID`, ausência de papel
inventado, reconciliação ativa/histórico e contagens sem duplicidade.
