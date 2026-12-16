# Cabra — DESIGN.md

> **Fonte oficial de verdade visual do Cabra.** Toda tela nova ou modificada deve
> obedecer a este documento. O que estiver aqui prevalece sobre qualquer estilo herdado.
>
> Identidade: **RED NEON — preto, branco e vermelho.** Uma marca reconhecível ao abrir
> o aplicativo, com o vermelho direcionando o olhar e o preto/branco sustentando a
> estrutura. **Estados operacionais usam cores semânticas próprias** (verde, âmbar,
> vermelho e cinza): o vermelho da marca nunca representa saúde, conexão ou sucesso.

A implementação real vive em:

- Tokens e utilitários de superfície: [`src/renderer/styles.css`](src/renderer/styles.css)
- Componentes base: [`src/renderer/components/ui`](src/renderer/components/ui)
- Marca e ícone oficial: [`src/renderer/components/brand`](src/renderer/components/brand)
- Arte vetorial mestre: [`src/renderer/assets/brand/cabra-mark.svg`](src/renderer/assets/brand/cabra-mark.svg)
- Demonstração viva: tela **Design System** (`/#/design`)

---

## 1. Princípios

1. **Preto, branco e vermelho na marca.** Superfícies neutras, ações e destaques em
   vermelho. Verde, âmbar, vermelho e cinza aparecem **somente** para estados
   operacionais reais — nunca como decoração.
2. **O vermelho da marca direciona o olhar.** Ele aparece em ações, itens ativos e
   números importantes — nunca como fundo de todos os cartões nem como sinônimo de
   “saudável”.
3. **Vermelho neon é identidade.** `#FF1738` é o tom de assinatura, usado em brilhos,
   anéis de foco e destaques; `#E5092F` é o vermelho de ação.
4. **Contraste primeiro.** Texto branco sobre vermelho no tema claro, texto preto sobre
   vermelho no tema escuro. Nenhum par abaixo de AA quando há texto.
5. **Consistência total.** As mesmas tokens e os mesmos componentes em 100% das telas.
   Cabeçalho, sidebar, painel, provedores, cotas, diagnóstico, workspace e notificações
   derivam do mesmo estado observado.

---

## 2. Paleta oficial

Cores fixas da marca, centralizadas em tokens. Nenhum `hex` solto em componente.

### 2.1 Vermelhos

| Token | Valor | Função |
| --- | --- | --- |
| `red-neon` | `#FF1738` | Destaque principal, brilho, foco |
| `red-primary` | `#E5092F` | Botão principal, ações, links |
| `red-deep` | `#B80020` | Pressionado, estados mais densos |
| `red-dark` | `#780014` | Detalhes escuros, crítico no tema claro |
| `red-soft` | `#FF5269` | Indicadores secundários, leitura no escuro |
| `red-pale` | `#FFE3E8` | Fundo suave no tema claro |
| `red-300` | `#FF7A93` | Tinta vermelha para texto no tema escuro |

### 2.2 Neutros

| Token | Valor | Função |
| --- | --- | --- |
| `pure-black` | `#000000` | Preto absoluto, sidebar, painéis de ênfase |
| `night` | `#090909` | Fundo escuro, overlays |
| `dark-surface` | `#121212` | Superfícies escuras |
| `dark-elevated` | `#1B1B1B` | Cards e painéis |
| `graphite` | `#262626` | Elementos secundários, bordas escuras |
| `gray` | `#777777` | Texto secundário |
| `silver` | `#B8B8B8` | Texto auxiliar, contorno forte |
| `soft-white` | `#F5F5F5` | Fundo claro secundário |
| `pure-white` | `#FFFFFF` | Fundo claro principal |

### 2.3 Exceções documentadas

- **Logos de provedores:** os logotipos oficiais de empresas mantêm **as cores
  originais**, porque são identidade de terceiros e precisam continuar reconhecíveis
  (`src/renderer/assets/providers/brand-icons.generated.ts`).
- **Cores semânticas de estado:** verde, âmbar, vermelho e cinza descritos na seção 3
  são permitidos **apenas** para comunicar estado operacional observado, sempre com
  ícone e texto. Nenhum outro componente pode usar cor fora da paleta.

---

## 3. Tokens semânticos

Nomes estáveis, valores diferentes por tema. **Componentes consomem apenas estes tokens.**

| Token | Claro | Escuro | Função |
| --- | --- | --- | --- |
| `canvas` | `#FFFFFF` | `#090909` | Fundo da aplicação |
| `surface` | `#FFFFFF` | `#121212` | Cartões e painéis |
| `panel` | `#F5F5F5` | `#1B1B1B` | Barras, cabeçalhos, controles |
| `elevated` | `#FFFFFF` | `#1B1B1B` | Modais e elementos flutuantes |
| `raised` | `#F5F5F5` | `#262626` | Hover de superfícies |
| `line` | `#E7E7E7` | `#262626` | Contorno fino (1 px) |
| `line-strong` | `#B8B8B8` | `#3D3D3D` | Contorno de campos e ênfase |
| `ink` | `#000000` | `#FFFFFF` | Texto principal |
| `ink-soft` | `#262626` | `#F5F5F5` | Texto forte secundário |
| `ink-muted` | `#777777` | `#B8B8B8` | Texto secundário |
| `ink-faint` | `#A3A3A3` | `#8A8A8A` | Texto auxiliar e legendas |
| `accent` | `#E5092F` | `#FF1738` | Ação principal |
| `accent-soft` | `#FF1738` | `#FF5269` | Hover e brilho |
| `accent-dim` | `#B80020` | `#B80020` | Pressed |
| `accent-ink` | `#FFFFFF` | `#090909` | Texto sobre `accent` |
| `focus` | `#FF1738` | `#FF5269` | Anel de foco |
| `success` | `#15803D` | `#4ADE80` | Conectado, saudável, sucesso |
| `warning` / `warning-fill` | `#B45309` / `#D97706` | `#FBBF24` / `#F59E0B` | Conectando, reconectando, atenção |
| `danger` / `clay-fill` | `#B91C1C` / `#DC2626` | `#FF7A93` / `#FF5269` | Desconectado, erro, crítico |
| `info` | `#6B7280` | `#B8B8B8` | Informação neutra / observado |
| `spark` / `spark-ink` | `#FF5269` / `#C50E28` | `#FF5269` / `#FF7A93` | Destaque secundário da marca |

### 3.1 Regra semântica

- **Sucesso/verde** → conectado, saudável, íntegro, concluído com sucesso.
- **Atenção/âmbar** → conectando, reconectando, verificando, perto do limite.
- **Erro/vermelho de estado** → desconectado, falha, crítico, esgotado.
- **Cinza/neutro** → pausado, desativado, desconhecido ou sem dado.
- **Vermelho da marca (`accent`)** → ação, destaque, item ativo. **Nunca** significa
  conectado ou saudável.
- **Nunca só cor:** todo estado vem acompanhado de **ícone + texto**, e deriva de dados
  realmente observados. Sem observação, o estado é “desconhecido”, não “saudável”.

### 3.2 Sidebar

A barra lateral é **preta nos dois temas** — é a base da identidade. Tokens próprios:
`sidebar`, `sidebar-line`, `sidebar-ink`, `sidebar-muted`, `sidebar-faint`,
`sidebar-hover`, `sidebar-active`.

### 3.3 Janela e cabeçalho

- **Uma única arquitetura de controles.** No Windows, o app usa o **overlay nativo** do
  Electron (`titleBarStyle: "hidden"` + `titleBarOverlay`) com minimizar, maximizar,
  restaurar e fechar do sistema. Não existem controles customizados via IPC concorrendo
  com os nativos; em macOS/Linux a barra nativa do sistema é preservada.
- **Reserva obrigatória.** A primeira linha do cabeçalho tem exatamente a altura do
  overlay (`52 px`) e reserva `148 px` à direita para os botões nativos. Essa reserva é
  aplicada por estilo inline a partir de `src/shared/window.ts`; classes responsivas
  como `sm:px-4` não podem sobrepor a reserva.
- **Contrato compartilhado:** `TITLEBAR_HEIGHT`, `WINDOW_CONTROLS_WIDTH` e
  `windowChromeOptions(platform)` vivem em `src/shared/window.ts` e são usados pelo
  processo principal e pelo renderer. Testes de regressão garantem a reserva.

---

## 4. Marca e ícone oficial

- **Arte mestre:** `src/renderer/assets/brand/cabra-mark.svg` — **cabra de corpo inteiro,
  vista de lado, olhando para a direita**, quatro patas, chifres, orelha, focinho, barba e
  cauda visíveis, sobre **fundo vermelho sólido**.
- Cores da arte: fundo `#E5092F`, cabra `#FFFFFF`, contorno `#000000`, detalhes em
  preto e vermelho (`#FF1738`, `#FFC9D3`).
- Sem texto, sem moldura, sem recorte: a cabra permanece inteira e legível em 16 px.
- **Rasterização oficial:** `npm run brand:art` gera os PNGs a partir do SVG; `npm run icons`
  gera `build/icon.ico` (16→256), `resources/icon.png`, `resources/tray.png` (variante
  legível da bandeja, sem fundo) e os assets de `src/renderer/assets/brand/`.
- **Favicon / splash / logo:** `public/favicon.png`, `docs/images/cabra-splash.png`,
  `docs/images/cabra-logo-light.png` e `docs/images/cabra-logo-dark.png`.
- Nada é redesenhado dentro dos componentes: `CabraMark` e `CabraMascot` consomem o vetor.

---

## 5. Formas, superfícies e componentes

- **Contorno fino de 1 px** em cards, campos, chips e divisores (`line` / `line-strong`).
- **Raios:** cards `16px` (`rounded-2xl`), itens internos `12px`/`10px`, pills completas.
- **Sombra discreta** apenas para elevar superfícies (`--shadow-card`), nunca vidro,
  `blur` decorativo ou `backdrop-filter`.
- **Feedback físico:** botões afundam **1 px** no clique (`active:translate-y-[1px]`).
- **Brilho neon** apenas em elementos ativos (`--shadow-glow`), de forma discreta.
- **Hierarquia de botões:** `primary` (vermelho) → `secondary` (contorno) → `ghost` →
  `subtle` → `danger`. `outline` usa contorno vermelho.

Variantes de botão: `primary`, `success`, `warning`, `secondary`, `outline`, `ghost`,
`subtle`, `danger`.

---

## 6. Tipografia

- Família única: **Nunito** (empacotada localmente, funciona offline).
- Pesos: **800** títulos e números; **700** subtítulos, botões e rótulos; **500** corpo.
- Números de consumo sempre **tabulares** (`.tabular`).
- Títulos podem usar vermelho como destaque; textos corridos são neutros.

---

## 7. Gráficos e indicadores

- Séries e anéis usam **vermelho + neutros** (`chart-1..6`).
- Anéis independentes por limite; cotas compartilhadas em um único anel.
- Cada indicador exibe percentual, valor utilizado, limite, restante, tipo da cota,
  próximo reset e origem dos dados.
- **Nunca inventar percentuais.** Sem dado: anel tracejado e `—`, jamais 100%.
- Animações suaves de preenchimento (sem saltos) e funcionamento nos dois temas.

---

## 8. Ícones

- Interface e ações: **Lucide** — cada botão, seção e item de navegação tem ícone próprio.
- Marcas de provedores: **logotipos oficiais reais** (nunca iniciais, nunca emojis).
- Tamanhos e alinhamentos padronizados (`h-3.5 w-3.5` em botões, `h-4 w-4` em ícones de
  seção, `h-[15px] w-[15px]` na navegação).

---

## 9. Temas

Três modos: **claro**, **escuro** e **automático** (segue o Windows). A preferência é
persistida em `cabra.theme` e a interface reage instantaneamente.

- **Claro:** fundo branco e `soft-white`, texto preto, botões e links vermelhos,
  sidebar preta. Estados usam `success`/`warning`/`danger`/`info` conforme a seção 3.
- **Escuro:** fundo preto/noite, superfícies em `#121212`/`#1B1B1B`, cards em grafite,
  texto branco, vermelho neon nos elementos ativos, botões com texto preto sobre neon.
  Estados mantêm contraste AA nos tons semânticos escuros.

---

## 10. Movimento

- Botões afundam 1 px; nav tem indicador animado.
- Anéis e barras animam o preenchimento (≈700 ms, curva suave).
- Conquistas: pulo discreto (`.celebrate-pop`). Ilustrações: balanço leve (`.sway`).
- Erros: balanço curto (`.shake`). Carregamento: shimmer sutil.
- **`prefers-reduced-motion` desativa tudo** — obrigatório.

---

## 11. Acessibilidade

- Contraste AA sempre que possível; foco visível em vermelho neon nos dois temas.
- Navegação por teclado; `aria-label`/`role` em controles só-ícone; tooltips.
- Estado nunca só por cor: sempre **cor + ícone + texto**. Cores semânticas derivam do
  mesmo snapshot observado em todas as telas.
- Gráficos acompanhados de valores textuais.
- Layout responsivo (360 px → telas largas) sem overflow horizontal.

---

## 12. Como usar

1. Consuma **tokens semânticos** (`bg-surface`, `text-ink`, `border-line`, `bg-accent`…).
   Nunca `hex` solto em componente.
2. Reutilize os componentes de `components/ui` em vez de recriar estilos.
3. Valide a mudança na tela **Design System** (`/#/design`) nos dois temas antes de publicar.
