# Cabra — DESIGN.md

> **Fonte oficial de verdade visual do Cabra.** Toda tela nova ou modificada deve
> obedecer a este documento. O que estiver aqui prevalece sobre qualquer estilo herdado.
>
> Identidade: **brasileira, equilibrada, divertida e organizada**. Linguagem visual de
> "adesivo" inspirada na clareza de produtos amigáveis, **sem copiar marcas, personagens
> ou recursos proprietários de terceiros**.

A implementação real vive em:

- Tokens e utilitários de superfície: [`src/renderer/styles.css`](src/renderer/styles.css)
- Componentes base: [`src/renderer/components/ui`](src/renderer/components/ui)
- Marca e ícone oficial: [`src/renderer/components/brand`](src/renderer/components/brand)
- Demonstração viva: tela **Design System** (`/#/design`)

---

## 1. Princípios

1. **Chapado, nunca vazado.** Cores sólidas, contornos visíveis, zero sombras suaves.
2. **Cinco cores, um sistema.** Verde, amarelo, azul, branco e vermelho-terroso com peso
   visual equilibrado. Nenhuma cor domina sozinha.
3. **Físico e tátil.** Botões são adesivos: contorno de 2 px, borda inferior espessa e
   afundamento no clique.
4. **Legível e acessível.** Estados sempre com cor **+** ícone **+** texto. Contraste
   verificado nos dois temas.
5. **Consistência total.** As mesmas tokens e os mesmos componentes em 100% das telas.

---

## 2. Paleta brasileira

As cores fixas da marca (iguais nos dois temas). Nenhuma cor fora desta lista.

| Token | Valor | Função |
| --- | --- | --- |
| `green` — verde brasileiro | `#00A859` | Identidade, sucesso, progresso |
| `anxious` — verde ansioso | `#58CC02` | **Botão principal**, conquistas, destaques |
| `light-green` — verde claro | `#D7FFB8` | Superfícies de conquista e realces |
| `leaf` — verde folha | `#A5ED6E` | Detalhes e ilustrações |
| `sun` — amarelo brasileiro | `#FFD400` | Atenção, conquistas, indicadores, dados |
| `blue` — azul brasileiro | `#0064D0` | Navegação, links, informações |
| `spark` — azul faísca | `#1CB0F6` | Links e botões de contorno |
| `paper` — papel quente | `#F6F4EE` | Fundo secundário |
| `clay` — vermelho-terroso | `#B85E46` | Estados críticos, alertas, erros |
| `night` — tinta da noite | `#000437` | Painéis de ênfase |
| `pencil` — cinza lápis | `#777777` | Textos secundários |
| `charcoal` — cinza principal | `#4B4B4B` | Texto principal |
| `outline` — contorno | `#AFAFAF` | Bordas fortes |
| `white` | `#FFFFFF` | Fundo principal e superfícies |

### 2.1 Regra semântica (obrigatória)

- **Verde** → sucesso, progresso positivo, botão principal, conquistas, títulos destacados.
- **Amarelo** → atenção, conquistas, indicadores de consumo, dados, avisos não críticos.
- **Azul** → links, navegação secundária, botões de contorno, informações.
- **Vermelho-terroso** → estados críticos, erros, alertas importantes, destaques quentes.
- **Branco** → fundo, superfícies, cards, leitura e contraste.

Versões de leitura: `warning` (`#9A6B00` no claro) é o amarelo legível para texto e ícones;
`warning-fill` (`#FFD400`) é o amarelo cheio para preenchimentos e gráficos. O
vermelho-terroso tem pequenos ajustes de tom apenas para contraste (`danger` = `#A84A32`
no claro), mantendo-se reconhecível.

### 2.2 Distribuição equilibrada

Cada cor tem papel recorrente — não deixe o verde dominar:

- **Navegação (sidebar):** cada área tem um tom próprio (Painel verde, Provedores azul,
  Modelos amarelo, Cotas terroso, Workspace azul-faísca, Mascotes amarelo…).
- **Cards de métricas:** cada card recebe um tom distinto (borda superior + chip colorido).
- **Gráficos e anéis:** paleta `chart-1..6` (verde, amarelo, azul, terroso, faísca, folha).
- **Badges e estados:** sempre com a cor do significado + ícone + texto.

---

## 3. Superfícies e fundos

- **Papel branco** — fundo padrão, superfícies, cards, áreas de leitura (`canvas`, `surface`).
- **Papel quente** (`paper`) — fundo secundário, cabeçalhos de seção, controles (`panel`).
- **Verde ansioso** — botão principal, progresso, conquistas e uma faixa de destaque.
- **Verde de história** (`light-green`) — fundo suave de conquistas e realces de sucesso.
- **Tinta da noite** (`night`) — painéis de ênfase e blocos especiais (ex.: faixa de
  resumo do painel, tooltips). No tema escuro vira um painel contornado.

Utilitários: `.surface-card` (card padrão), `.brand-band` (faixa de ênfase),
`.brand-chip` (chip de logotipo de provedor).

---

## 4. Componentes — linguagem de adesivo

Regras absolutas:

- **Contorno de 2 px** em botões, badges, campos, cards e chips.
- **Cantos de 12 px** (`--radius-md`); pills usam raio total.
- **Cores chapadas.** Proibido: gradientes, sombras suaves (blur), `backdrop-filter`,
  vidro (Liquid Glass) e `blur` decorativo.
- **Feedback físico:** botões têm borda inferior de 4 px e afundam `2px` no `:active`.
- **Hierarquia:** primário (verde) → secundário (branco/contorno) → fantasma → perigo.
- **Botões de contorno:** fundo branco, **borda e texto azuis**.
- **Campos:** contorno `line-strong`, foco em azul com anel suave.

Variantes de botão: `primary`, `success`, `warning`, `secondary`, `outline`, `ghost`,
`subtle`, `danger`.

---

## 5. Tipografia

- Família única: **Nunito** (empacotada localmente, funciona offline).
- Pesos: **800** títulos de seção e números; **700** subtítulos, botões e rótulos;
  **500** corpo.
- Números de consumo sempre **tabulares** (`.tabular`).
- Títulos podem usar verde como destaque; **textos corridos são neutros**.
- Amarelo, azul e vermelho-terroso aparecem em elementos visuais, nunca em palavras soltas.
- Caixa alta com espaçamento apenas em rótulos e botões.

---

## 6. Ícones e marca

- Ações e interface: **Lucide** — cada botão, seção e item de navegação tem ícone próprio.
- Marcas de provedores: **logotipos oficiais reais** (nunca iniciais, nunca emojis).
- **Ícone oficial do aplicativo:** a arte anexada (cabra tecnológica nas cores brasileiras).
  Fonte única: `build/icon-source.png`; derivados gerados por `npm run icons`.
  Nunca redesenhar, distorcer ou substituir por interpretação própria.

---

## 7. Temas

Dois temas completos com tokens próprios (não é inversão de branco/preto) e modo
**automático** que segue o sistema. Preferência persistida (`cabra.theme`).

- **Claro:** branco e papel quente como base; verde, amarelo e azul distribuídos;
  vermelho-terroso como acento; texto escuro; contornos perceptíveis; cards chapados.
- **Escuro:** tinta da noite e tons profundos; superfícies distintas entre si; cores
  brasileiras adaptadas para leitura; texto claro; contornos visíveis; gráficos legíveis.

Tokens semânticos: `canvas`, `surface`, `panel`, `elevated`, `raised`, `line`,
`line-strong`, `ink`, `ink-soft`, `ink-muted`, `ink-faint`, `accent`, `accent-soft`,
`accent-dim`, `accent-ink`, `success`, `info`, `spark`, `warning`, `warning-fill`,
`danger`, `clay-fill`, `header`, `chart-1..6`.

---

## 8. Movimento

- Botões afundam `2px` no clique (transição curta).
- Conquistas: pequeno pulo de mola (`.celebrate-pop`).
- Ilustrações: balanço suave (`.sway`).
- Indicadores: transições discretas de preenchimento (anéis e barras).
- Feedbacks de sucesso e erro (`.shake`).
- Carregamento: shimmer sutil.
- **`prefers-reduced-motion` desativa tudo** — obrigatório.

---

## 9. Acessibilidade

- Contraste adequado nos dois temas; foco visível (anel azul).
- Navegação por teclado; `aria-label`/`role` em controles só-ícone; tooltips.
- Estado nunca só por cor: sempre cor + ícone + texto.
- Gráficos acompanhados de valores textuais.
- Layout responsivo (360 px → telas largas) sem overflow.

---

## 10. Como usar

1. Consuma **tokens semânticos** (`bg-surface`, `text-ink`, `border-line-strong`…).
   Nunca hex solto em componente.
2. Reutilize os componentes de `components/ui` em vez de recriar estilos.
3. Valide a mudança na tela **Design System** (`/#/design`) nos dois temas antes de publicar.
