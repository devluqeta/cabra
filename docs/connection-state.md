# Estado de conexão — Cabra 3.3

O Cabra tem **uma única fonte de verdade** para conexão: o snapshot
`ConnectionStatus` observado pela descoberta local e atualizado pelo stream SSE.
Cabeçalho, sidebar, painel, provedores, cotas, diagnóstico, configurações e Agent
Workspace derivam desse snapshot. Nenhuma tela simula conexão, latência ou saúde.

## Contrato

`src/shared/semantics.ts` expõe os seletores puros:

- `connectionView(connection, paused)` → `{ key, label, detail, tone, pulse }`
- `eventStreamView(eventStream)` → `{ key, label, detail, tone }`

`src/renderer/hooks/use-connection.ts` aplica esses seletores sobre o bootstrap e é
consumido pelo topbar, sidebar, painel, configurações e diagnóstico. O hook não cria
uma segunda consulta: ele lê o mesmo cache de bootstrap.

## Estados

| `ConnectionStatus.state` | Chave visual | Tom | Significado |
| --- | --- | --- | --- |
| ausente | `unknown` | cinza | primeira leitura ainda não chegou |
| `connecting` | `connecting` | âmbar | descoberta local em andamento |
| `connected` | `connected` | verde | API local respondeu com dados reais |
| `disconnected` | `disconnected` | vermelho de estado | nenhuma instância respondeu |
| `error` | `error` | vermelho de estado | a API respondeu com erro |
| pausado | `paused` | cinza | coleta suspensa por preferência |

O stream SSE tem estados próprios:

| `eventStream` | Rótulo | Tom |
| --- | --- | --- |
| `connected` | SSE ao vivo | verde |
| `reconnecting` | SSE reconectando | âmbar |
| `disconnected` | SSE desconectado | vermelho de estado |
| `disabled` | SSE desativado | cinza |
| ausente | SSE aguardando | cinza |

## Fluxo observado

1. A descoberta marca `connecting` antes de cada varredura (sem regredir uma conexão
   já estabelecida).
2. Em sucesso, grava URL, versão, PID, autenticação e passos de diagnóstico; em falha,
   grava `error` com a mensagem real.
3. O SSE atualiza `lastEventAt` e o estado do stream; reconexões passam por
   `reconnecting` antes de voltar a `connected`.
4. Eventos `connection` do processo principal fazem patch direto no cache de bootstrap
   e invalidam as consultas derivadas, mantendo todas as telas sincronizadas.

## Invariantes

- Vermelho da marca (`accent`) nunca é usado para “conectado” ou “saudável”.
- `connected` só aparece após uma resposta real da API; ausência de dado é `unknown`.
- O topbar e a sidebar mostram o mesmo rótulo e o mesmo tom do painel/diagnóstico.
- A reconexão do SSE não gera enxurrada de notificações: ver
  [notifications.md](notifications.md).

## Testes

`tests/semantics.test.ts` cobre a matriz de estados, tons e rótulos.
`tests/window-chrome.test.ts` cobre o contrato da janela.
