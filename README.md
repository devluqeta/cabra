# Cabra

> **ALL PROVIDERS. ALL MODELS. ALL AGENTS. ONE CONTROL CENTER.**
>
> **RED NEON AI CONTROL CENTER · SUA IA. SEU CONTROLE.**

![License: MIT](https://img.shields.io/badge/License-MIT-e5092f.svg)
![Platform: Windows](https://img.shields.io/badge/Platform-Windows%2010%2F11-ff1738.svg)
![Electron](https://img.shields.io/badge/Electron-39-b80020.svg)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-780014.svg)
![Design System](https://img.shields.io/badge/Design%20System-Red%20Neon-000000.svg)

![Cabra — Red Neon](docs/images/cabra-logo-light.png)

**Cabra** é um centro de controle desktop para Windows que reúne provedores, modelos,
cotas, consumo, agentes, sessões e mascotes de IA em uma única interface local, segura
e orientada por dados reais. A integração com o OpenCode é a principal fonte de dados,
e a arquitetura está preparada para acompanhar outras ferramentas e ambientes de IA.

Desktop control center for Windows that brings AI providers, models, quotas, usage,
agents, sessions and mascots into a single local, secure, real-data interface.

**Criador:** Lucas de Almeida · **Marca:** Lucas Dev BR · **GitHub:** [devluqeta](https://github.com/devluqeta) · **Repositório:** [devluqeta/cabra](https://github.com/devluqeta/cabra)

---

## Português

### O que é

O **Cabra** conecta-se à instalação local do OpenCode Desktop, lê o catálogo real de
provedores e modelos, importa o histórico de uso em modo somente leitura e exibe as
cotas que cada provedor realmente informa — sem inventar percentuais e sem enviar
credenciais para servidores externos do aplicativo.

### Identidade — RED NEON

- **Cabra**, a mascote oficial: uma **cabra de corpo inteiro, vista de lado**, olhando
  para a direita, sobre **fundo vermelho sólido** — o ícone oficial do aplicativo,
  presente no executável, instalador, bandeja, atalhos e na própria interface.
  Arte vetorial mestre: [`src/renderer/assets/brand/cabra-mark.svg`](src/renderer/assets/brand/cabra-mark.svg).
- **Preto, branco e vermelho neon** (`#FF1738` / `#E5092F`) na marca. **Estados
  operacionais** usam cores semânticas independentes: verde = conectado/saudável,
  âmbar = conectando/atenção, vermelho de estado = desconectado/erro, cinza =
  pausado/desativado/desconhecido. O vermelho da marca nunca significa saúde.
- **O vermelho direciona o olhar**: ações, navegação ativa, indicadores de marca e
  detalhes de destaque. Preto e branco sustentam a estrutura.
- **Status sempre coerente**: cabeçalho, sidebar, painel, provedores, cotas,
  diagnóstico e workspace derivam do mesmo estado observado, sem simulação.
- **Sidebar preta** nos dois temas, com item ativo em vermelho neon.
- **Tema claro, escuro e automático**, com alternância instantânea e persistente.
- Design system oficial: [DESIGN.md](DESIGN.md) · referência viva em **Design System** (`/#/design`).
- **Logos reais** de todos os provedores (nunca iniciais), empacotados localmente e
  mantendo as cores oficiais das marcas.
- Ícones de interface com Lucide.

### Capturas

| Painel — tema claro | Painel — tema escuro |
| --- | --- |
| ![Painel claro](docs/images/screen-dashboard-light.png) | ![Painel escuro](docs/images/screen-dashboard-dark.png) |

| Mascotes | Agent Workspace |
| --- | --- |
| ![Mascotes](docs/images/screen-mascots-light.png) | ![Agent Workspace](docs/images/screen-workspace-dark.png) |

**Identidade visual:** ![Ícone](docs/images/icon-1024.png) — cabra de corpo inteiro, de perfil,
sobre fundo vermelho sólido. Splash: `docs/images/cabra-splash.png`. Logo horizontal para
fundo claro: `docs/images/cabra-logo-light.png`; para fundo escuro: `docs/images/cabra-logo-dark.png`.
Todas as telas são capturadas por `npm run screenshots` em `artifacts/visual/`.

### Destaques

- **Assistente de primeiro uso**: detecta a instalação do OpenCode, a API local,
  provedores, modelos e credenciais disponíveis, e oferece importação com autorização.
- **Importação automática segura**: lê a API local (`/api/credential`) e o `auth.json`
  do CLI, associa cada credencial ao adaptador correto e grava no cofre **DPAPI** do
  Windows. O segredo nunca é exibido, registrado ou enviado ao renderer.
- **Detecção de novas credenciais**: verificação periódica configurável, com aviso no
  aplicativo, opção "não mostrar novamente" e importação manual sempre disponível.
- **Dashboard com anéis de cota**: gauges circulares por limite independente, cotas
  compartilhadas como um único anel, origem da informação (OFICIAL / CABEÇALHO /
  ESTIMADO / MANUAL / INDISPONÍVEL) e contagem regressiva de reset.
- **Agent Workspace**: escritório visual, quadro Kanban, lista e linha do tempo
  montados **somente** a partir de sessões e eventos reais do OpenCode. Sessões,
  tarefas e subagentes são reconciliados por IDs reais; sem evidência de agente, o
  cartão mostra “Agente não identificado”. Veja [docs/workspace.md](docs/workspace.md).
- **Alertas persistentes por categoria** (sucesso, informação, atenção e erro), com
  leitura, filtros, limpeza, deduplicação e link para a tela de origem. Veja
  [docs/notifications.md](docs/notifications.md).
- **Conexão única e observada**: um só estado alimenta todas as telas; SSE, descoberta,
  provedores e cotas usam os mesmos seletores semânticos. Veja
  [docs/connection-state.md](docs/connection-state.md) e [docs/status-colors.md](docs/status-colors.md).
- **Mascotes originais**: oito personagens vetoriais + a Cabra oficial, com estados
  animados, associação por agente e modo flutuante arrastável.
- **Atividade em tempo real** via SSE com reconexão e reconciliação com o histórico.
- **Privacidade por padrão**: telemetria externa desativada e nenhum armazenamento de
  prompts, respostas ou código.

### Tecnologias

Electron 39 · React 19 · TypeScript estrito · Vite 7 · Tailwind CSS 4 · Radix UI ·
TanStack Query · Zustand · Recharts · Lucide · Simple Icons via
`@lobehub/icons-static-svg` · Nunito · SQLite (`node:sqlite`) · `safeStorage` (DPAPI).

### Requisitos

- Windows 10/11 x64.
- Node.js 22+ (apenas para desenvolvimento/compilação).
- OpenCode Desktop instalado e, de preferência, em execução.

### Instalação

1. Baixe o instalador da seção **Releases** (quando publicado) ou compile localmente.
2. Execute o instalador NSIS e abra o aplicativo.
3. No primeiro uso, o assistente procura o OpenCode. Escolha **Importar minhas
   credenciais** ou **Configurar depois**.

> O instalador não é assinado com certificado de código, então o Windows SmartScreen
> pode exibir um aviso.

### Desenvolvimento

```powershell
npm install
npm run dev          # Vite + Electron em modo desenvolvimento
npm run typecheck    # verificação de tipos (main + renderer)
npm test             # suíte de testes (Vitest)
npm run scan:secrets # varredura de segredos
npm run verify       # typecheck + segredos + testes
npm run build        # build do renderer + processo principal
npm run smoke        # abre o app real, percorre as telas e gera screenshots
npm run screenshots  # screenshots das telas nos temas claro e escuro
npm run brand:icons  # regenera os glifos de marca a partir das fontes originais
npm run brand:art   # rasteriza o SVG mestre da marca (ícone, logos, splash)
npm run icons        # regenera o ícone do app, do instalador e da bandeja
npm run package:win  # instalador NSIS em release/
```

### Migração da versão anterior

O repositório anterior (`devluqeta/opencode-control-center`) foi renomeado para
[`devluqeta/cabra`](https://github.com/devluqeta/cabra); o histórico, as estrelas e as
issues foram preservados e o identificador técnico continua o mesmo. Ao abrir o **Cabra**
pela primeira vez:

- Se o diretório de dados do Electron mudar por causa do novo nome, o banco local,
  o cofre DPAPI (blobs cifrados) e os logs são copiados do perfil anterior para o novo
  de forma transacional — **sem apagar nada na origem**.
- O `appId`, o banco SQLite e as credenciais importadas são preservados.

### Segurança e credenciais

- Chaves são cifradas com **DPAPI** via `safeStorage`; o banco guarda apenas o blob.
- O renderer recebe somente pré-visualizações mascaradas.
- A importação exige autorização; recusar não impede importações futuras.
- Nenhuma configuração do OpenCode é alterada.
- O histórico contém apenas telemetria (provedor, modelo, tokens, custo, horários).
- Consulte [SECURITY.md](SECURITY.md) para reportar vulnerabilidades.

### Arquitetura

```
src/
  shared/    tipos, matemática de cota, seletores semânticos e contrato da janela
  main/      descoberta, importação, SQLite, cofre, adaptadores, alertas, IPC, migração
  renderer/  React, design system, temas, páginas, gráficos radiais, workspace, mascotes
    components/brand/        marca oficial (vetor), ícone e logos de provedores
    components/ui/           componentes base do design system
    themes/                  ThemeProvider claro/escuro/automático
    assets/brand/            SVG mestre da cabra + PNGs gerados
    assets/providers/        glifos de marca gerados
tests/       unitários + integração (importação, workspace, semântica, janela, segurança, marca, tema, migração)
scripts/     build, smoke, screenshots, ícones oficiais, glifos de marca, varredura de segredos
```

Detalhes do design em [DESIGN.md](DESIGN.md), arquitetura em [RELATORIO.md](RELATORIO.md),
conexão em [docs/connection-state.md](docs/connection-state.md), cores de estado em
[docs/status-colors.md](docs/status-colors.md), notificações em
[docs/notifications.md](docs/notifications.md) e workspace em [docs/workspace.md](docs/workspace.md).

### Provedores suportados

| Provedor | Fonte de cota | Confiabilidade |
| --- | --- | --- |
| OpenRouter | `GET /api/v1/key` | OFICIAL |
| Token Harbor | `GET /api/cli/free-tier` | OFICIAL |
| Groq | cabeçalhos `x-ratelimit-*` reais | CABEÇALHO |
| Google AI Studio | uso observado + limites manuais | ESTIMADO/MANUAL |
| OpenCode | `/api/experimental/usage/limits` | OFICIAL |
| Genérico | endpoint HTTPS/loopback configurado | MANUAL |
| Observados | nenhum endpoint | INDISPONÍVEL |

Cada provedor usa o **logotipo oficial da marca** (ou um glifo genérico de IA quando
não há marca identificável) — nunca iniciais.

### Limitações conhecidas

- Groq não expõe endpoint de cota restante; sem o plugin de cabeçalhos a cota fica `INDISPONÍVEL`.
- Google AI Studio não fornece cota restante; percentuais derivam de limites informados.
- OpenRouter informa cota gratuita diária sem data absoluta de reset.
- Mascote flutuante é uma sobreposição dentro da janela (não uma janela sempre-no-topo).
- Sem certificado de assinatura de código.

### Contribuindo

Leia [CONTRIBUTING.md](CONTRIBUTING.md) e [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
Pull requests são bem-vindos.

### Licença

MIT — veja [LICENSE](LICENSE). Logos de terceiros pertencem às respectivas marcas;
os glifos de provedores vêm de `@lobehub/icons-static-svg` (MIT).

---

## English

### What it is

**Cabra** connects to your local OpenCode Desktop installation, reads the real
provider/model catalog, imports usage history in read-only mode and displays the quotas
each provider actually reports — no fabricated percentages, no credential uploads.

### Highlights

- **First-run wizard** that detects OpenCode, the local API, providers, models and
  available credentials.
- **Secure automatic import** from `/api/credential` and the CLI `auth.json`, stored in
  the Windows **DPAPI** vault.
- **New-credential detection** with configurable polling and manual import anytime.
- **Circular quota gauges** per independent limit, shared quotas as a single ring, with
  reliability labels and reset countdowns.
- **Agent Workspace** built strictly from real OpenCode sessions and events.
- **Original mascots**: eight characters plus the official Cabra, with animated states
  and a draggable floating mode.
- **Real provider logos**, light/dark/automatic themes and a documented design system.
- **Red Neon identity**: black, white and neon red, with a full-body goat mark.

### Identity — Red Neon

- **Red Neon identity**: black, white and neon red for the brand. Operational states use
  independent semantic colours: green = connected/healthy, amber = connecting/attention,
  state red = disconnected/error, gray = paused/disabled/unknown. Brand red never means
  healthy.
- **Official Cabra mark**: a full-body goat in side profile on a solid red background —
  the app icon, installer, tray, shortcuts and in-app brand.
- **Black sidebar**, red active state and neutral surfaces; red directs the eye.
- **One observed connection state** shared by header, sidebar, dashboard, providers,
  quotas, diagnostics and workspace.
- **Real provider logos** keep their official colours (third-party brand exception).
- **Light/dark/automatic themes** and a documented design system ([DESIGN.md](DESIGN.md)).

### Development

```powershell
npm install
npm run verify       # typecheck + secret scan + tests
npm run brand:art    # rasterize the master SVG into every brand asset
npm run icons        # app, installer and tray icons
npm run smoke
npm run package:win
```

### Security

Keys are encrypted with DPAPI and never exposed to the renderer or logs.
See [SECURITY.md](SECURITY.md).

### License

MIT — see [LICENSE](LICENSE).
