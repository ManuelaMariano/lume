# DESIGN — lume.

Estética Y2K de câmera digital dos anos 2000: fundo branco, roxo intenso nas ações, papel lilás, detalhes de prata cromada, gradientes suaves, retículas discretas e brilho holográfico leve.

## Cores
| Token | Hex | Uso |
|---|---|---|
| `--purple` | #7209B7 | ações, borda do ingresso, links |
| `--violet` | #931DDB | foco, destaques |
| `--deep` | #330047 | títulos, texto do ingresso |
| `--lilac` | #DCC5FF | papel do ingresso, aba ativa |
| `--lavender` | #F2EAFF | fundos suaves, cards |
| `--white` | #FFFFFF | fundo, canhoto |
| `--silver` | #C0C0C0 | base do cromado |

Temas do ingresso (`THEMES` em `js/tickets.js`): Purple Dream (padrão), Pink Gloss, Blue Pop, Silver Star, Midnight, Lavender — cada um define `paper`, `paperBack`, `stub`, `border`, `ink`, `accent`, `soft`.

Paletas Y2K (v0.3): Chiclete, Uva Elétrica, Céu de Gel, Cereja, Água de Piscina, Cyber Lime, Pêssego Pop, Menta, Pérola, Grafite, Pink Noturno, Pôr do Sol. Contraste mínimo do texto: 4,5 na intensidade inicial de qualquer textura e 3 na máxima.

Enfeites: vetor, contorno branco de adesivo recortado, sombra leve, brilhos de metal, resina ou cetim. Distância mínima do corte: 10 unidades (1 mm no ingresso de 9 cm).

## Tipografia
- **Poppins** 500/600/700/800 e itálico 800/900 — títulos pesados e inclinados, texto de interface.
- **Doto** 900 — datas `DD.MM.AAAA` e número da memória (matriz de pontos). Os pontos separadores da data são desenhados como círculos para ficarem legíveis.
- Títulos de tela: `clamp(1.9rem, 8vw, 2.6rem)`, peso 800, tracking −0,02em.

## Componentes
- **Logo**: “lume.” Poppins 900 itálico, gradiente roxo, órbita elíptica fina (#b892ef) e estrela cromada de 4 pontas (`js/art.js`).
- **Botão primário**: pílula, gradiente #a046ef → #7209B7 → #56078f, brilho interno, sombra roxa; ao pressionar desce 2px.
- **Botão “+”**: quadrado 64px, raio 20px, mesmo gradiente.
- **Barra inferior**: branca, raio 30px, borda #e8dcf8, sombra; 4 abas (Início, Acervo, Álbum, Perfil); ativa com fundo lilás; respeita `safe-area-inset-bottom`.
- **Banner**: gradiente lilás, retícula branca mascarada, órbita, brilho cônico, câmera SVG flutuando e duas estrelas piscando.
- **Meu álbum**: cada mês é uma página lilás com retícula e etiqueta inclinada de fita holográfica; legenda e botão de salvar sob o ingresso, nunca sobre ele.
- **Falha ao guardar**: painel rosado claro, começa por “Nada foi perdido”, três ações empilhadas.
- **Modais**: folha inferior no celular, centralizados ≥ 640px; foco preso e restaurado.

## Ingresso (unidades 900 × 300, proporção 3:1)
| Elemento | Frente | Verso (canhoto à esquerda) |
|---|---|---|
| Contorno | raio 22, recortes laterais r=14 em y=150, picote em x=768 com recortes r=12 | picote em x=132 (ou 768 com `backStub:'right'`) |
| Foto | x12 y12 448×276, raio 18 | extras: coluna de 164 px |
| Estrela | 58 px em (24,22) — vira o botão de favorito na tela | — |
| Título | x488, largura 268, 64→27 px, até 2 linhas (≥52 px) ou 3 | 33 px, até 2 linhas |
| Cidade | ícone de pino 29 px + Poppins 600 26 px | meta 18 px com ícones |
| Data | Doto 900 33 px | data por extenso |
| Canhoto | código de barras 74 px + número vertical | QR 94 px ou código de barras, “lume.” |
| Borda | 6 (normal), 3 (fina), 10 (grossa) | igual |

Tamanhos de impressão: 90×30, 150×50, 180×60 mm ou personalizado (≥ 60 mm). Alvo 300 ppp.

## Comportamento por tela
- **Celular (padrão)**: coluna única; acervo em 3 colunas; ações do detalhe em grade 4×2.
- **≤ 360px**: abas menores, ações em 3 colunas, campos lado a lado viram coluna.
- **≥ 640px**: modais centralizados; acervo em 4 colunas; ações em 7 colunas.
- **≥ 900px**: conteúdo até 900px; lista de ingressos com até 780px de largura; acervo em 5 colunas; configuração de impressão em duas colunas com prévia fixa.
- **Movimento**: tudo desliga com `prefers-reduced-motion` ou com a preferência “Animações e efeitos” no Perfil. Flash nunca repete em menos de 2,5 s.
