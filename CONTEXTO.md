# CONTEXTO — lume. (v0.4.0)

Documento para quem continuar o projeto sem acesso à conversa original.

## Objetivo
Diário fotográfico gratuito, em pt-BR, que transforma memórias (foto + história) em ingressos 3:1 colecionáveis, baixáveis, compartilháveis e **imprimíveis** (prioridade do produto). 100% estático, compatível com GitHub Pages em `/lume/`, sem servidor, conta, IA ou APIs pagas. Sem dedicatórias, nomes pessoais ou referências à criadora na interface.

## Referências visuais
`docs/design/inicio.png` e `docs/design/ingressos.png`. Elementos seguidos: logo “lume.” itálico pesado com órbita e estrela cromada; banner lilás “Nova memória” com câmera prateada de lente lilás e chaveiro de estrela; ingresso horizontal com foto à esquerda, área lilás, picote, canhoto branco com código de barras vertical; barra inferior branca arredondada com aba ativa lilás. Tudo é construído em SVG/HTML/Canvas — nenhuma captura é usada como fundo.

## Estilo
Ver `DESIGN.md`. Paleta: #7209B7, #931DDB, #330047, #DCC5FF, #F2EAFF, #FFFFFF, #C0C0C0. Fontes: Poppins (títulos e texto) e Doto (datas em matriz de pontos).

## Arquitetura
SPA com rotas por hash (`#/inicio`, `#/acervo`, `#/ingressos`, `#/perfil`, `#/privacidade`, `#/editor[/id][?foto=id][?rascunho=id][?nova=1]`, `#/ingresso/:id[?novo=1]`). Cada tela é uma `<section>` em `index.html` renderizada por uma função; a rolagem de cada tela é guardada ao sair. O detalhe do ingresso é um modal **roteado** (o botão Voltar fecha). Sem framework e sem build.

### Módulos
| Arquivo | Papel |
|---|---|
| `js/app.js` | init, rotas, Início, Meu álbum (filtros/seleção/carregamento progressivo), detalhe, privacidade, registro do SW |
| `js/tickets.js` | **modelo central**: `layoutTicket()` gera operações em unidades 900×300; `renderTicketSVG()` (tela) e `renderTicketCanvas()` (PNG/PDF/impressão) consomem as mesmas operações. Temas, fontes, bordas, adesivos. `resolveColors()` junta tema e ajustes; `textureOf()` valida o acabamento; `guards` são as caixas protegidas |
| `js/scene.js` | descrição vetorial compartilhada (formas, grupos, degradês) desenhada em SVG e em Canvas |
| `js/textures.js` | geradores das 10 texturas, com semente fixa e véu atrás dos textos |
| `js/decor.js` | os 25 enfeites, contorno de adesivo, `settle()` (posição permitida mais próxima), posições prontas e validação |
| `js/stage.js` | prévia interativa da etapa Estilo (toque, arrasto, ampliar, controles) |
| `js/color.js` | mistura e contraste de cores |
| `js/photos.js` | importação (tipo/tamanho), decodificação com `imageOrientation: 'from-image'`, EXIF (sem GPS), miniatura 480², versão de tela 1600px, `cropRect()` compartilhado, filtros por matriz de cor, cálculo de ppp |
| `js/editor.js` | 4 etapas, recorte, validação, rascunho automático em fila (500 ms), gravação e painel de falha |
| `js/database.js` | IndexedDB, migrações, transações com reabertura da conexão, conferência da gravação, rascunhos, exclusão segura de fotos |
| `js/store.js` | estado em memória + configurações/perfil |
| `js/print.js` | tamanhos, `computeLayout()`, `backSlot()` (duplex), prévia, `window.print()`, PDF (jsPDF), folha de teste |
| `js/export.js` | Salvar na galeria, Mais formatos, Web Share |
| `js/album-export.js` | ZIP com um JPEG por ingresso |
| `js/zip.js` | escrita de ZIP sem compressão, em partes |
| `js/gallery.js` | Acervo, álbuns, visualizador |
| `js/profile.js` | perfil, estatísticas, preferências, instalação, créditos, tutorial |
| `js/backup.js` | ZIP (escrito por `zip.js`, lido com fflate), diálogo compartilhar/baixar, lembrete (`backupStatus`), validação/sanitização, mesclar/substituir em transação |
| `js/demo.js` | demonstração (`demo: true`), excluída de backup e estatísticas |
| `js/ui.js` | card do ingresso e virada 3D |
| `js/fx.js` | flash, sons Web Audio |
| `js/art.js`, `js/icons.js` | SVGs próprios |
| `js/utils.js` | DOM seguro (`el()` usa textContent), datas sem fuso, modais acessíveis, toasts |

### Dependências e versões
jsPDF 4.2.1 (carregado sob demanda), fflate 0.8.4, exifr 7.1.3 lite, qrcode-generator 2.0.4. Dev: playwright 1.63.0, pdfjs-dist 6.2.108. Node ≥ 18.

## Fluxo dos dados
Arquivo → `importPhoto()` (copia os bytes, valida, reduz se for enorme, decodifica, gera `display` e `thumb`, lê EXIF) → rascunho (`draft.newPhotos`) → autosave em `kv` → `saveMemory(memory, newPhotos, { draftId })` numa transação, relida e conferida → evento `lume:data` → `loadAll()` → re-render. Tela: `renderTicketSVG` com recorte em URL de objeto (cache). Saída: `renderTicketCanvas` com a foto **original**.

## Modelo do IndexedDB (banco `lume`, versão 1)
- `memories` (keyPath `id`; índices `date`, `createdAt`):
  `{ id, number, title, date 'AAAA-MM-DD', time 'HH:MM', city, location, category (id), description, quote, people[], coverPhotoId, photoIds[], musicUrl, theme, style{font,filter,border,barcode,qr,chrome, colors?{paper,stub,border,ink,accent}, texture?{kind,intensity 5–100,area both/paper/stub}}, stickers[], decor?[{id,kind,x,y,size,rot,flip,z}], seed?, crops{photoId:{zoom,cx,cy,rot}}, favorite, demo, createdAt, updatedAt }`
- `photos` (keyPath `id`): `{ id, blob (original), display (JPEG ≤1600px), thumb (JPEG 480²), type, name, size, width, height (já orientados), takenAt, takenTime, exif{make,model,iso,fNumber,exposureTime,focalLength}, favorite, demo, createdAt }`
- `albums`: `{ id, name, photoIds[], createdAt }`
- `categories`: `{ id, name, builtIn, order }` (padrões `cat-0`…`cat-9`)
- `kv`: `settings` (inclui `lastBackupAt`, `backupSnoozeUntil`, `storageTipShown`), `profile` (foto como Blob), `memorySeq` (número sequencial das memórias), `draft:<id>` e `draft-photo:<id>:<foto>` (rascunhos)

### Migrações
`MIGRATIONS` em `database.js`. Para mudar o esquema: aumente `DB_VERSION`, adicione `MIGRATIONS[n]` e **nunca altere migrações antigas**. O Service Worker não toca no IndexedDB.

## Decisões técnicas e justificativas
- **Campos de estilo opcionais** (v0.3): `colors`, `texture`, `decor` e `seed` não exigem migração do IndexedDB. Ausentes, o ingresso sai idêntico ao da v0.2. Sem `seed`, usa-se um hash do `id`.
- **Enfeites**: `x`, `y` são o centro em unidades 900 × 300; `size` é o lado da grade 100 × 100. `layoutTicket` reaplica `settle()` ao desenhar: se um título cresce, a peça desvia do texto em todas as saídas.
- **Texturas só na frente**: o verso e o QR ficam limpos para leitura.
- **Paletas novas** têm `detail` (pino, picote), `inkBack` (texto do verso) e `stubInk`. Os seis temas antigos não usam esses campos.
- **Sem build/framework**: o projeto precisa continuar editável no VS Code/GitHub por qualquer pessoa; GitHub Pages serve direto.
- **Layout único em operações de desenho** (`tickets.js`): garante que tela, PNG e PDF tenham as mesmas proporções, recorte, tema e tipografia. Medição de texto via Canvas após `document.fonts.load`.
- **Verso espelhado** (canhoto à esquerda), como um papel virado de lado. Na impressão com virada “por cima”, o verso usa `backStub: 'right'`.
- **Orientação EXIF**: o navegador aplica ao decodificar; nunca giramos de novo pelo EXIF (evita rotação dupla). Rotação manual é guardada em `crops`.
- **Data sem fuso**: datas são strings `AAAA-MM-DD`; a data EXIF é lida como texto (`reviveValues: false`).
- **Filtros por matriz de pixels** em vez de `ctx.filter` (Safari não suporta de forma confiável).
- **PDF**: imagem JPEG a 300 ppp do ingresso posicionada em mm exatos; página complementar vetorial (Helvetica) para textos que não cabem.
- **Impressão**: folhas `.sheet` em mm + `@page { size: A4 …; margin: 0 }` injetado; orientamos escala 100%.
- **Guarda dos dados**: sem servidor, a proteção é o backup. `openBackupDialog()` gera o ZIP antes do clique (o Web Share exige gesto recente) e oferece compartilhar ou baixar; `backupStatus()` decide o lembrete. GitHub como armazenamento foi avaliado e descartado para o público geral (exige conta e token); a sincronização planejada é com Google Drive `appDataFolder`.
- **Backup**: fotos regeneram `display`/`thumb` na restauração; tudo gravado numa única transação.
- **Bytes, não `File`** (v0.4): o Chrome guarda um `File` como referência; se a galeria mexe no arquivo, a gravação falha para sempre. Sempre copiamos para um `Blob` próprio.
- **Rascunhos em `kv`**: sem aumentar `DB_VERSION`, a 0.3.1 continua abrindo o banco se for preciso voltar.
- **Galeria**: o site não sabe se a imagem foi mesmo gravada; as mensagens falam em download iniciado ou menu aberto.
- **SW**: página e arquivos saem do cache da mesma versão, e a versão nova entra pelo aviso “Atualizar”; só a página do app com resposta válida vira cópia offline; recarrega a página apenas quando a pessoa clica em “Atualizar”.
- **CSP** em `<meta>`: só `self`, `blob:` e `data:` para imagens.

## Estado dos recursos
**Concluídos e testados (Chromium):** todas as etapas 1–10 do plano — ver lista no README e `TESTES.md`.
**Parciais:** recorte só da capa; adesivos em posições fixas; “posição da foto” é feita pelo recorte; perfil sem recorte da foto; distribuição na folha sempre alinhada ao topo.
**Pendentes:** testes em Safari/Firefox e aparelhos reais; impressão física; texto vetorial no ingresso do PDF.

## Erros conhecidos
- Nenhum erro de console nos testes automatizados.
- No Safari, `navigator.canShare({files})` pode exigir gesto recente; por isso o arquivo é gerado antes do clique em Compartilhar.

## Tentativas anteriores (o que não funcionou)
- `exifr` lite com `pick: [...]` lança erro (dicionário ausente no build lite) → usamos blocos `ifd0/exif` sem `pick`.
- Animar `.reveal .ticket` sobrescrevia o `rotateY(180deg)` do verso → a animação agora é no `.flip`.
- `clients.claim()` + recarregar em `controllerchange` recarregava a 1ª visita → só recarrega após o pedido de atualização.

## Próximas tarefas
Ver `ROADMAP.md` e `HANDOFF.md`.
