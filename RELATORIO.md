# Cabra — Relatório técnico

Aplicativo desktop para Windows 11 que monitora, em tempo real, o uso e as cotas reais dos provedores de IA usados pelo OpenCode Desktop. Não usa dados simulados, percentuais inventados nem presunções de disponibilidade.

---

## 1. Visão geral

- **Nome:** Cabra (anteriormente *OpenCode Control Center*; repositório renomeado para `devluqeta/cabra`)
- **Versão:** 3.3.0
- **Plataforma:** Windows 11 x64
- **Base:** Electron 39.8.10 (Chromium + Node.js 22) com `safeStorage` (DPAPI), notificações nativas e bandeja do sistema
- **Interface:** React 19 + TypeScript estrito + Vite + Tailwind CSS 4 + Radix + TanStack Query + Zustand + Recharts + Lucide
- **Identidade:** **Red Neon** — preto, branco e vermelho (`#FF1738` / `#E5092F`) na marca; cores semânticas independentes para estados (verde conectado/saudável, âmbar atenção, vermelho de estado para erro, cinza desconhecido); cabra de corpo inteiro de perfil sobre fundo vermelho como ícone oficial; tema claro/escuro/automático; logos oficiais de provedores
- **Idioma:** Português (Brasil), fuso padrão `America/Sao_Paulo`
- **Persistência:** SQLite local (`node:sqlite`) com migrações, índices e histórico
- **Instalador:** `npm run package:win` → `release/Cabra-<versão>-Setup.exe` (NSIS x64)

### Por que Electron, e não Tauri

Não há toolchain Rust/cargo instalada na máquina. O Electron oferece exatamente os recursos exigidos sem dependências adicionais: DPAPI via `safeStorage`, notificações nativas, bandeja, SSE/HTTP direto no processo principal e empacotamento NSIS. O renderer roda isolado (`contextIsolation`, `sandbox`, sem `nodeIntegration`) e conversa apenas por IPC validado.

---

## 2. Arquitetura

```
src/
  shared/            tipos, matemática de cota, seletores semânticos e contrato da janela
  main/
    lib/             logger, erros, HTTP, caminhos, database (SQLite)
    services/        settings, vault, discovery, opencode-client, catalog,
                     opencode-importer, quota-service, adapters, alerts,
                     usage-service, monitor, plugin-manager, exporter
    index.ts         janela, bandeja, autostart, ciclo de vida
    ipc.ts           canais IPC validados
    preload.ts       ponte `window.occ` (nunca expõe segredos)
  renderer/
    components/      kit próprio (Radix), layout, cotas, gráficos, listas
    pages/           Painel, Provedores, Modelos, Cotas, Uso, Atividade,
                     Alertas, Configurações, Diagnóstico
    hooks/           consultas TanStack Query, eventos e conexão central
```

- **Main process:** descoberta do OpenCode, coleta (SSE + importador SQLite somente leitura), adaptadores de cota, avaliação de alertas, SQLite, cofre DPAPI.
- **Renderer:** somente apresentação. Nenhuma credencial, nenhum acesso a arquivos e nenhuma requisição externa.
- **IPC:** cada canal valida tipo/tamanho; mensagens de erro não incluem segredos.

### Fluxo de dados

1. `discovery` localiza a API local do OpenCode (arquivo `service.json`, processos, portas em uso, último endpoint e override manual). Nenhuma porta fixa é presumida.
2. `opencode-client` autentica com HTTP Basic (`opencode:<senha do service.json>` ou senha manual no cofre).
3. `catalog` carrega provedores e modelos reais da API local.
4. `opencode-importer` lê **somente metadados** de mensagens assistentes/compactação do SQLite do OpenCode (tokens, custo, modelo, horário) e faz upsert idempotente por ID de mensagem.
5. `adapters` consultam endpoints oficiais de cota por provedor.
6. `usage-service` agrega por provedor, modelo, período e sessão.
7. `alerts` avalia patamares independentes e deduplica por chave de ocorrência.
8. Eventos SSE atualizam o painel em tempo real; o renderer invalida as consultas.

---

## 3. Integrações reais

| Provedor | Fonte real | Observações |
| --- | --- | --- |
| **OpenCode (desktop)** | `GET /api/info`, `/api/provider`, `/api/model`, `/api/session/active`, `/api/experimental/usage/limits`, `/api/event` (SSE) | Basic auth; workspace/orçamentos quando declarados |
| **OpenRouter** | `GET https://openrouter.ai/api/v1/key` | `usage*`, `is_free_tier`, `free_model_daily_requests`; cota gratuita compartilhada; envio de `rate_limit` |
| **Token Harbor** | `GET https://tokenharbor.ai/api/cli/free-tier` | `used_pct`, `exhausted`, `models`, período; cache respeitado (`max-age`) |
| **Groq** | Cabeçalhos reais `x-ratelimit-*` de respostas do OpenCode | Não dispara requisições artificiais; sem plugin permanece indisponível |
| **Google AI Studio** | Uso observado + limites manuais + erros HTTP 429 reais | Não existe endpoint de cota restante; estimativas rotuladas localmente |
| **Genérico** | Endpoint HTTPS/loopback configurado pelo usuário | Mapeamento por caminho JSON; usado para provedores futuros |
| **Observados** | Nenhum endpoint | Aparecem apenas com uso real, marcados como `INDISPONÍVEL` |

### Exemplo de leitura real da OpenRouter

```json
{ "data": { "is_free_tier": true, "usage_monthly": 0.00150345,
  "free_model_daily_requests": { "used": 0, "limit": 50, "remaining": 50 } } }
```

### Exemplo real do Token Harbor

`used_pct: 100`, `exhausted: false`, 4 modelos gratuitos e período explícito em UTC — todos exibidos exatamente como retornados.

---

## 4. Mecanismo de eventos

- Conexão SSE em `GET /api/event` com reconexão exponencial (1 s → 30 s), watchdog de heartbeat de 45 s e cancelamento.
- Tipos tratados: `server.connected`, `session.usage.updated`, `session.usage.recorded`, `session.step.started`, `session.step.ended`, `session.step.first-token`, `session.model.selected`, `session.created`, `session.deleted`, `session.idle`, `session.error`, `session.execution.*`, `session.compacted`, `provider.updated`.
- Cada frame real tem o formato `{ id, created, type, data }`; tokens por mensagem chegam em `session.step.ended` e o acumulado da sessão em `session.usage.updated`.
- O app mantém a coleta ao pausar apenas a exibição e reconcilia eventos com o importador ao reconectar.

### Plugin opcional

Para provedores que só expõem cota em cabeçalhos (Groq/Google), um plugin local pode ser instalado com autorização. Ele:

- roda um receptor em `127.0.0.1:41917` com token;
- retém apenas status e cabeçalhos `x-ratelimit-*` / `retry-after`;
- cria backup do `opencode.json` antes de qualquer alteração;
- nunca lê prompts, respostas ou código;
- exige reinício do OpenCode para entrar em vigor, sem reinício automático.

---

## 5. Cotas e confiabilidade

Cada limite é um **medidor independente** (RPM, RPH, RPD, TPM, TPD, ITPM, OTPM, janelas semanais/mensais, créditos, plano, compartilhado). Percentuais nunca são combinados entre provedores nem presumidos.

| Selo | Significado |
| --- | --- |
| **OFICIAL** | Valor retornado por endpoint oficial do provedor |
| **CABEÇALHO** | Valor extraído de cabeçalhos reais de resposta |
| **ESTIMADO** | Uso observado combinado a um limite informado |
| **MANUAL** | Limite digitado pelo usuário |
| **INDISPONÍVEL** | Sem fonte automática — exibido como tal, nunca como 100% |

Quando não há percentual, a interface mostra “Quota não disponível para consulta automática”. Reset só aparece quando a fonte informa; nunca se assume meia-noite.

Alertas em 50/70/80/90/95/100%, desativáveis, com notificação nativa do Windows e deduplicação por provedor + medidor + patamar + período.

---

## 6. Credenciais e privacidade

- Criptografia via `safeStorage` do Windows (DPAPI); o banco guarda apenas blob cifrado (`credentials.cipher BLOB`).
- A interface recebe somente pré-visualização mascarada.
- O valor completo nunca vai para logs, renderer, localStorage ou JSON.
- Credenciais do OpenCode só são copiadas após autorização explícita na interface.
- Histórico contém apenas telemetria: provedor, modelo, tokens, custo, horários e (opcionalmente) IDs de sessão. Não há prompts, respostas, código, arquivos de projeto, senhas ou tokens no banco.
- Telemetria externa permanece fixa em desativada.
- Todos os dados ficam no computador, exceto as consultas HTTPS feitas diretamente aos provedores.

---

## 7. Instalação

### Instalador

1. Execute `release/OpenCode-Control-Center-1.0.0-Setup.exe`.
2. Escolha a pasta de instalação (por usuário, sem elevação obrigatória).
3. Abra o OpenCode Desktop e depois o Control Center; a descoberta é automática.
4. Para cotas da OpenRouter/Token Harbor, abra o provedor → **Configuração** → **Importar do OpenCode** (autorização explícita) ou cole a chave.

### Desenvolvimento

```powershell
npm install
npm run dev       # Vite + Electron em modo desenvolvimento
npm test          # testes unitários e de integração
npm run build     # typecheck + renderer + main
npm run smoke     # abre o app, percorre todas as telas e gera screenshots
npm run package:win
```

Requisitos: Node.js 22+ e Windows 10/11.

---

## 8. Testes e verificação

- **`npm run typecheck`:** sem erros nos projetos `node` e `web`.
- **`npm test`:** 92 testes em 12 arquivos — todos aprovados.
  - `quota.test.ts` (17): matemática, ausência de percentual, janelas independentes, fusos/buckets, durações Go.
  - `adapters.test.ts` (9): OpenRouter, Token Harbor, Groq e Google com `fetch` mockado, incluindo provas de que nenhuma requisição artificial é feita e de que cotas ausentes continuam indisponíveis.
  - `opencode-client.test.ts` (3): servidor HTTP real em loopback, Basic auth, respostas embrulhadas e parsing SSE de `session.step.ended`.
  - `database.test.ts` (9): migrações, índices, upsert idempotente, agregados por provedor/modelo/sessão, dedupe de alertas, snapshots e cabeçalhos.
  - `alerts.test.ts` (8): patamares, esgotamento, deduplicação, notificação nativa e alertas de sistema.
  - `security.test.ts` (12): poluição de protótipo, normalização de configurações, remoção de cabeçalhos sensíveis, bloqueio de HTTP externo/URLs com credenciais, cofre DPAPI simulado, ausência de colunas de conversa e de texto puro em disco.
  - `catalog.test.ts` (3): deduplicação de modelos (bug real de IDs repetidos), normalização e recarga persistida.
  - `credential-import.test.ts` (9): detecção por API e auth.json, mascaramento, importação DPAPI, deduplicação, rotação/atualização, provedor sem adaptador, remoção segura, cofre indisponível e ausência de texto puro.
  - `workspace.test.ts` (7): sessões reais, estados ao vivo, papéis derivados, falhas por atividade, integrações honestas e normalização de mascotes/notificações.
  - `brand-icons.test.ts` (6): resolução de marca por ID/alias, fallback genérico, ausência de iniciais (geometria vetorial real) e cobertura de todas as marcas referenciadas.
  - `theme.test.ts` (4): modos aceitos, modo automático, persistência e aplicação da classe `.dark`.
  - `data-migration.test.ts` (5): cópia transacional do banco/WAL/logs, preservação do perfil antigo, não sobrescrita e casos inertes.
- **`npm run smoke`:** abre o app Electron real, valida Painel, Provedores, Modelos, Cotas, Uso, Atividade, Alertas, Configurações, Diagnóstico, detalhe de provedor (aba Configuração), detalhe de modelo e layout móvel em 420 px sem overflow horizontal. Gera screenshots em `artifacts/`.
- **Integração real observada em execução:** OpenCode v2.5.1 descoberto em `127.0.0.1:28894`, SSE ao vivo, catálogo com centenas de modelos, histórico importado com tokens/custo reais e cotas de provider consultadas quando há credencial.

---

## 9. Limitações conhecidas

- **OpenRouter:** a cota gratuita diária é informada sem data absoluta de reset; o reset aparece como não informado.
- **Token Harbor:** `used_pct: 100` com `exhausted: false` é exibido literalmente; o app não infere disponibilidade.
- **Groq:** sem endpoint de cota restante. Sem o plugin de cabeçalhos, a cota fica como `INDISPONÍVEL`; o app não faz requisições artificiais.
- **Google AI Studio:** não há endpoint de cota restante; percentuais derivam de limites manuais e uso observado, rotulados como estimativa local.
- **Sem credencial vinculada**, provedores com adaptador oficial aparecem sem medidores; o uso observado continua visível.
- **Assinatura de código:** o instalador não é assinado (`no code signing certificate`), então o SmartScreen pode avisar.
- **Auditoria npm:** 17 avisos (12 moderados, 3 altos, 2 críticos) em dependências transitivas de empacotamento; nenhum afeta o runtime do renderer, que não tem acesso a Node.
- **Fuso:** cotas com reset definido por regra usam `America/Sao_Paulo`; valores de API em UTC são convertidos para exibição local.

---

## 10. Atualização 2.0.0

### Funcionalidades adicionadas

- **Assistente de primeiro uso** com detecção de instalação, API local, provedores, modelos e credenciais; botões *Importar minhas credenciais* e *Configurar depois*.
- **Importação automática** a partir de `/api/credential` e `auth.json` do CLI, associada por `integrationID`/prefixo e gravada no cofre DPAPI.
- **Botão global "Atualizar e importar"** na barra superior, com resumo por provedor.
- **Detecção de novas credenciais** com polling configurável, aviso no aplicativo, opção "não mostrar novamente" e importação manual sempre disponível.
- **Anéis circulares de cota** por provedor no painel, com cotas compartilhadas como anel único, cores contextuais, percentual real e estado indisponível honesto.
- **Agent Workspace** com quatro visões (escritório, quadro, lista, linha do tempo) a partir de sessões reais, papéis derivados e integrações declaradas.
- **Biblioteca de oito mascotes originais** (robô, gato, raposa, onça, alien, minimalista, humanoide, abstrato) com estados animados, mascote principal, associação por agente, favoritos e modo flutuante arrastável.
- **Nova central de credenciais** em Configurações (importação automática, notificações, intervalo, lista mascarada, reabrir assistente).
- **Perfil isolado para testes** via `OCC_DATA_DIR`, usado no smoke para validar instalação limpa.

### Preservado

- Descoberta do OpenCode, cliente HTTP/SSE, catálogo, importador SQLite somente leitura, sete adaptadores, cofre DPAPI, alertas, exportação, 61 testes originais e instalador NSIS.

### Segurança da importação

- Segredos nunca vão ao renderer, logs, localStorage ou JSON de configuração.
- Impressões digitais SHA-256 (uso interno, não exibidas) comparam origem e cópia segura.
- Falha de leitura não apaga credencial válida; remoção na origem é apenas reportada.
- Nenhuma configuração do OpenCode é alterada.

### Testes e verificação

- `npm run typecheck`: sem erros.
- `npm test`: **77 testes em 9 arquivos**.
- `npm run smoke`: onboarding, 12 telas (incluindo Workspace e Mascotes), detalhes de provedor/modelo e layout móvel em 420 px.
- `npm run scan:secrets`: nenhum segredo nos arquivos versionados.

### Publicação

- Repositório preparado com `.gitignore`, `README.md` (PT/EN), `LICENSE` (MIT), `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, `.editorconfig`, `.github/workflows/ci.yml`, `.github/workflows/release.yml` e Dependabot. Screenshots privados não são versionados.
- **Repositório público:** https://github.com/devluqeta/cabra
- **Release:** https://github.com/devluqeta/cabra/releases (instalador NSIS anexado pelo workflow).
- O instalador local é gerado em `release/Cabra-<versão>-Setup.exe`.
- Redirecionamento preservado do nome anterior (`devluqeta/opencode-control-center` → `devluqeta/cabra`).

---

## 11. Atualização 3.0.0 — Cabra

### Identidade

- Produto rebatizado para **Cabra** (ALL PROVIDERS. ALL MODELS. ALL AGENTS. ONE CONTROL CENTER.).
- Mascote oficial original: uma cabra tecnológica vetorial com estados animados
  (`CabraMascot`), integrada ao onboarding, estados vazios, biblioteca de mascotes e à
  identidade do aplicativo. Os **oito mascotes originais foram preservados**.
- Paleta auditada a partir do CSS real de **Lucas Dev BR** (verde `#00a859`, verde-escuro
  `#064b2b`, amarelo `#ffd400`, azul `#0064d0`, areia `#f6f4ee`, verde profundo `#061c13`,
  esmeralda `#45d66f`). Nenhuma cor inventada.
- Tipografia **Nunito** empacotada localmente; números tabulares nos indicadores.
- Tema **claro, escuro e automático**, com tokens semânticos distintos por tema
  (não apenas inversão), alternância instantânea e persistência em `localStorage`.
- Ícones de aplicativo, bandeja, instalador e favicon regenerados a partir do símbolo da cabra.

### Iconografia de provedores

- **Nenhum provedor é representado por iniciais.** Cada marca usa o logotipo oficial real,
  resolvido por ID/alias do adaptador (`lib/brands.ts`) e empacotado localmente como SVG
  (`assets/providers/brand-icons.generated.ts`, gerado por `scripts/build-brand-icons.mjs`).
- Fontes com licenças compatíveis: `@lobehub/icons-static-svg` (MIT) e glifos originais do
  projeto para provedores proprietários (Token Harbor) e para o próprio OpenCode.
- Provedores sem marca pública recebem um glifo genérico de IA, nunca uma marca aproximada.
- Componentes `BrandIcon` e `ProviderLogo` (chip com a cor oficial, adaptado ao tema).

### Interface e design system

- Design system centralizado em tokens (`styles.css`) — documentação em
  [docs/design-system.md](docs/design-system.md). Todos os componentes consomem tokens.
- Iconografia completa com Lucide: navegação, botões, seções e ações com ícone próprio e
  `aria-label`/tooltip em controles só-ícone.
- **Liquid Glass** (`liquid-glass-react`, MIT) aplicado seletivamente (seletor de tema e dock
  do mascote), com fallback sólido quando não há suporte ou o movimento está reduzido.
- Dashboard reorganizado em grupos de métricas: provedores conectados, modelos disponíveis e
  monitorados, agentes em atividade, alertas e tokens (entrada, saída, raciocínio e cache).
- Anéis radiais e gráficos funcionam nos dois temas (cores por token, não hex fixos).

### Compatibilidade e migração

- `appId` e o identificador técnico do repositório preservados
  (`com.devluqeta.opencodecontrolcenter`, `devluqeta/opencode-control-center`).
- Migração **transacional e não destrutiva** do diretório de dados: se o `productName` alterar
  o `userData`, o banco (`occ.db`), o WAL e os logs são copiados do perfil anterior
  (`opencode-control-center`) para o novo, **sem apagar a origem** (`lib/data-migration.ts`).
- Cofre DPAPI, credenciais importadas, configurações e histórico permanecem intactos.

### Novas dependências

- `@lobehub/icons-static-svg` (dev, MIT) — fonte dos glifos de marca.
- `@fontsource/nunito` (MIT) — tipografia empacotada offline.
- `liquid-glass-react` foi **incluída na 3.0.0 e removida na 3.1.0** (ver seção 12).

### Verificação

- `npm run typecheck`: sem erros (projetos `node` e `web`).
- `npm test`: **92 testes em 12 arquivos**.
- `npm run smoke`: onboarding + 12 rotas + detalhes de provedor/modelo + layout móvel em 420 px.
- `npm run screenshots`: telas nos temas claro e escuro em `artifacts/visual/`.
- `npm run scan:secrets`: nenhum segredo nos arquivos versionados.

---

## 12. Atualização 3.1.0 — Identidade visual completa (histórico)

> Identidade **substituída na 3.2.0** por Red Neon (ver seção 13). Mantida aqui como registro.

### Prioridade resolvida na 3.1: equilíbrio das cores brasileiras

A identidade anterior era quase monocromática em verde. A 3.1 distribui **cinco cores** com
peso equilibrado, cada uma com papel recorrente:

| Cor | Tokens | Papel |
| --- | --- | --- |
| Verde brasileiro | `green #00A859`, `anxious #58CC02`, `light-green #D7FFB8`, `leaf #A5ED6E` | Sucesso, progresso, botão principal, conquistas |
| Amarelo | `sun #FFD400` (`warning-fill` cheio / `warning` legível) | Atenção, indicadores, dados, destaques |
| Azul | `blue #0064D0`, `spark #1CB0F6` | Navegação, links, botões de contorno, informações |
| Branco | `white #FFFFFF`, `paper #F6F4EE` | Fundo, superfícies, cards, leitura |
| Vermelho-terroso | `clay #B85E46` (`clay-fill` / `danger` ajustado para contraste) | Crítico, erros, alertas, destaques quentes |

Distribuição: cada item da sidebar, cada card de métricas, cada badge, cada anel/gráfico e a
faixa de resumo do painel recebem um tom distinto (ver `chart-1..6` e o mapa de tons da navegação).

### Design system aplicado de verdade

- **`DESIGN.md`** criado na raiz como fonte oficial de verdade visual.
- Componentes base refeitos no estilo "adesivo": contorno de 2 px, cantos de 12 px, cores
  chapadas, borda inferior espessa e afundamento no clique.
- **Removidos**: gradientes, sombras suaves, `backdrop-filter`, vidro e `blur` decorativo.
- **Liquid Glass removido por completo**: componente, uso na interface, toggle de configuração
  e dependência `liquid-glass-react` (lock atualizado).
- Nova tela interna **Design System** (`/#/design`) com paleta, tipografia, botões, campos,
  badges, cards, anéis, barras, modais e animações — referência para mudanças futuras.

### Ícone oficial

- O ícone anexado é agora a identidade única do aplicativo. Fonte: `build/icon-source.png`.
- `npm run icons` reamostra a arte original (fidelidade total) e gera `build/icon.ico`
  (16–256), PNGs de 512 px, ícones de bandeja com fundo removido, `public/icon.png` e a marca
  em uso na interface (`assets/brand/cabra-mark.png`).
- Aplicado no executável, instalador NSIS, atalhos, barra de tarefas, bandeja, favicon e splash.

### Temas e acessibilidade

- Dois conjuntos de tokens semânticos (não é inversão) + modo automático persistido.
- Contraste revisado: amarelo cheio só em preenchimentos; texto usa `warning` legível.
- Foco visível em azul, navegação por teclado, `aria-label`/tooltip, estado sempre com
  cor + ícone + texto.

### Preservação de dados

- `appId` (`com.devluqeta.opencodecontrolcenter`) mantido para atualização in-place.
- Banco SQLite, cofre DPAPI, histórico, configurações, mascotes e tema permanecem intactos
  (migração transacional e não destrutiva em `lib/data-migration.ts`).

### Verificação

- `npm run typecheck`, `npm test`, `npm run scan:secrets`, `npm run build`, `npm run smoke`,
  `npm run screenshots`, `npm run package:win`.
- Instalador: `release/Cabra-3.1.0-Setup.exe`.

---

## 13. Atualização 3.2.0 — RED NEON (identidade atual)

### Objetivo

Substituir por completo a identidade verde/amarela/azul por uma identidade **preto, branco
e vermelho neon**, com refatoração visual de todas as telas, novo ícone oficial da marca e
preservação integral de dados e funcionalidades.

### Paleta e design system

- `src/renderer/styles.css` reescrito com a escala vermelha oficial (`#FF1738`, `#E5092F`,
  `#B80020`, `#780014`, `#FF5269`, `#FFE3E8`) e os neutros (`#000000`, `#090909`, `#121212`,
  `#1B1B1B`, `#262626`, `#777777`, `#B8B8B8`, `#F5F5F5`, `#FFFFFF`).
- Nenhuma cor de sistema fora da paleta: as classes `green/blue/sun/paper/anxious/leaf` e a
  antiga paleta de gráficos foram removidas. Os logos de provedores mantêm as cores oficiais
  (exceção documentada).
- `DESIGN.md` reescrito como fonte oficial da identidade Red Neon.
- Contorno fino de 1 px, cantos de 16 px em cards, sombra discreta, feedback físico de 1 px e
  brilho neon apenas em elementos ativos. Foco visível em `ring-focus` (vermelho neon).
- `--color-info` passou a ser um cinza neutro; estados continuam sempre com **cor + ícone + texto**.
- Sidebar **preta nos dois temas** (tokens `sidebar-*`), com item ativo em vermelho neon,
  indicador lateral animado e agrupamentos *Monitoramento* / *Sistema*.
- Tema claro: fundo branco, superfícies neutras, texto preto. Tema escuro: fundo preto/noite,
  cards em grafite, texto branco e botões com texto preto sobre vermelho neon (contraste AA).

### Novo ícone oficial — cabra de corpo inteiro

- Arte vetorial original em `src/renderer/assets/brand/cabra-mark.svg`: cabra **adulta, de
  corpo inteiro, vista de lado, olhando para a direita**, com quatro patas, dois chifres,
  orelhas, focinho, barba, cauda e coleira, sobre **fundo vermelho sólido**, sem cortes,
  sem texto e sem moldura.
- Pipeline: `npm run brand:art` (rasteriza o SVG via Electron/Chromium, offline) e
  `npm run icons` (gera `build/icon.ico` 16–256, `resources/icon.png`, `resources/tray.png`
  e `tray@2x.png`, `public/icon.png`, `public/favicon.png` e os assets de `assets/brand/`).
- **Bandeja:** variante legível com a cabra isolada sobre transparência real
  (`build/tray-source.png`), legível em barras claras e escuras.
- Novos entregáveis: logos horizontal claro/escuro (`assets/brand/cabra-logo-light.png`,
  `cabra-logo-dark.png`), splash (`docs/images/cabra-splash.png`) e ícone de 1024 px
  (`docs/images/icon-1024.png`).
- Janela do Electron: fundo `#090909`, controles da barra de título em preto/branco;
  favicon e splash atualizados; nenhuma referência à arte antiga permanece no aplicativo.

### Telas e componentes refatorados

Navegação (sidebar, drawer móvel, tab bar), cabeçalho, painel, provedores e detalhes, modelos
e detalhes, cotas, uso, atividade, alertas, configurações, diagnóstico, **Agent Workspace**,
**Mascotes** (paletas adaptadas para vermelho/neutro preservando a personalidade dos oito
personagens), **Central de Credenciais**, onboarding, assistente de importação, notificações,
modais, estados vazios/erro/carregando, **Design System** e a nova tela **Sobre** (`/#/about`).

### Preservação de dados

- `appId`, diretório de dados, SQLite/WAL, cofre DPAPI, histórico, configurações, preferências
  e dados das mascotes permanecem intactos (migração transacional não destrutiva).
- A troca do ícone não toca em nenhum dado de usuário.

### Verificação

- `npm run typecheck`, `npm test` (110 testes, incluindo novos testes de tokens, ausência da
  paleta antiga, ícone, `.ico`, bandeja, Electron e mascotes), `npm run scan:secrets`,
  `npm run build`, `npm run smoke`, `npm run screenshots`, `npm run icons` e `npm run package:win`.
- Instalador: `release/Cabra-3.2.0-Setup.exe`.

---

## 14. Atualização 3.3.0 — Auditoria corretiva de janela, estados e notificações

### Problemas e causas-raiz corrigidos

1. **Controles da janela sobre o cabeçalho.** A primeira linha usava `pr-[148px]`,
   mas a classe responsiva `sm:px-4` era gerada depois no CSS e sobrescrevia a reserva
   em telas ≥ 640 px; o relógio e os botões nativos ficavam no mesmo espaço. A altura
   do overlay (46 px) também não coincidia com a linha (52 px).
2. **Cores de estado sem significado.** `success`, `warning`, `danger` apontavam para
   variantes do vermelho da marca. O topbar/sidebar pintavam “conectado” de vermelho e
   os toasts de sucesso também.
3. **Estado de conexão fragmentado.** Topbar, sidebar, painel, diagnóstico e
   configurações recalculavam rótulos e tons localmente; a descoberta nunca reportava
   `connecting`, e o dashboard usava um snapshot diferente do restante.
4. **Workspace inventava papéis e duplicava sessões.** `roleFor()` derivava um “agente”
   do modelo/título; nós de histórico repetiam sessões ativas e `done` era contado em
   `idle` e `completed` ao mesmo tempo.
5. **Alertas sem categorias úteis e com spam.** O alerta de desconexão usava um bucket
   horário, gerando um alerta por hora enquanto o SSE permanecia caído; toasts não
   tinham ação/fechamento/deduplicação e o histórico não filtrava por fonte.
6. **Contagens e rótulos enganosos em telas secundárias.** Sincronização ociosa sem
   histórico aparecia como sucesso; estados do provedor/cota usavam vermelho para
   situações saudáveis; a tela de design ainda declarava ausência total de cores de
   estado.

### Correções aplicadas

- **Janela:** `src/shared/window.ts` define `TITLEBAR_HEIGHT = 52`,
  `WINDOW_CONTROLS_WIDTH = 148` e `windowChromeOptions(platform)`. O processo principal
  usa o overlay nativo apenas no Windows; a primeira linha do topbar aplica a reserva
  por estilo inline (imune à ordem do Tailwind), com relógio oculto em telas estreitas.
  Não há controles customizados via IPC concorrendo com os nativos.
- **Semântica:** tokens `success`/`warning`/`danger`/`info` independentes da marca em
  claro e escuro; `src/shared/semantics.ts` centraliza `connectionView`,
  `eventStreamView`, tons de provedor/cota/confiabilidade/agente e categorias/fontes de
  alerta. `src/renderer/lib/tone.ts` fornece classes utilitárias. Vermelho da marca
  nunca representa conectado/saudável.
- **Conexão central:** `useConnection()` lê o mesmo cache de bootstrap e alimenta
  topbar, sidebar, painel, configurações e diagnóstico. Eventos `connection` fazem patch
  do cache e invalidam consultas derivadas. A descoberta marca `connecting` antes de
  cada varredura.
- **Workspace:** identidade baseada em evidência (`agentID`/`parentID`), entidades
  `agent`/`subagent`/`session`, rótulo “Agente não identificado” sem evidência,
  reconciliação por `id`/`sessionID` (ativa substitui histórico), contagens sem
  duplicidade e integrações declaradas honestamente.
- **Notificações:** categorias sucesso/informação/atenção/erro com ícone e tom
  semântico, toasts com ação “Ver origem”, fechamento e deduplicação; histórico
  persistente com leitura individual/total, filtros de categoria e fonte, limpeza e
  links para a tela de origem. Desconexão de provedor deduplica por **geração de
  episódio** (reconexão fecha a geração); falha de sincronização deduplica por dia.
- **Telas auditadas:** painel, provedores, detalhe de provedor, modelos, detalhe de
  modelo, cotas, uso, atividade, alertas, configurações, diagnóstico, workspace,
  mascotes, onboarding e design system passaram a consumir os seletores/tokens
  semânticos.

### Documentação

- `DESIGN.md` atualizado com a regra semântica e o contrato de janela.
- Novos documentos: [docs/connection-state.md](docs/connection-state.md),
  [docs/status-colors.md](docs/status-colors.md),
  [docs/notifications.md](docs/notifications.md) e
  [docs/workspace.md](docs/workspace.md).
- `README.md` atualizado em português e inglês.

### Testes de regressão

- `tests/window-chrome.test.ts`: overlay nativo, altura/largura reservadas, ausência de
  `pr-[148px]` e de IPC de controles customizados.
- `tests/semantics.test.ts`: matriz de conexão/SSE, tons de provedor/cota/agente,
  categorias e caminhos de alerta, chave de deduplicação de toasts.
- `tests/workspace.test.ts`: identidade por `agentID`/`parentID`, “Agente não
  identificado”, reconciliação ativa/histórico e contagens sem dupla contagem.
- `tests/alerts.test.ts`: geração de desconexão/reconexão sem spam e deduplicação diária
  de sincronização.
- `tests/design-system.test.ts`: tokens semânticos independentes e documentação.

### Verificação

- `git diff --check`, `npm run typecheck`, `npm test`, `npm run smoke`,
  `npm run scan:secrets`, `npm run screenshots` e `npm run package:win`.
- Instalador: `release/Cabra-3.3.0-Setup.exe`.
