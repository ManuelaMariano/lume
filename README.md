<div align="center">

<img src="assets/icons/icon-192.png" width="88" alt="">

# lume.

**Para guardar o que o tempo leva.**

Um diário fotográfico que transforma lembranças em ingressos colecionáveis e imprimíveis.

**[✦ Abrir o lume.](https://manuelamariano.github.io/lume/)** · **[Baixar o projeto (ZIP)](https://github.com/ManuelaMariano/lume/archive/refs/heads/main.zip)** · [Como publicar](docs/publicacao.md) · [Cuidados com o acervo](docs/acervo.md)

</div>

## Do show ao álbum

Uma foto da noite, a cidade e a data do show viram a frente de um ingresso. No verso, cabe a história que só quem estava lá conhece. O **lume.** guarda esses bilhetes num álbum dentro do celular, salva a imagem de cada um e imprime uma folha inteira para recortar.

Tudo funciona **no navegador**, sem conta, sem servidor e sem enviar fotos para lugar nenhum.

| Início | Meu álbum | Detalhe | Impressão |
|---|---|---|---|
| ![Tela Início](docs/screenshots/inicio.png) | ![Meu álbum](docs/screenshots/ingressos.png) | ![Detalhe do ingresso](docs/screenshots/detalhe.png) | ![Configuração de impressão](docs/screenshots/impressao.png) |

| Verso | Editor | Acervo | Computador |
|---|---|---|---|
| ![Verso do ingresso](docs/screenshots/verso.png) | ![Editor](docs/screenshots/editor.png) | ![Acervo](docs/screenshots/acervo.png) | ![Versão para computador](docs/screenshots/desktop-ingressos.png) |

> As capturas usam a **demonstração** do app (dados e imagens fictícias geradas por código). Os estudos visuais originais estão em [docs/design](docs/design).

## Como acessar

| Versão | Disponibilidade |
| --- | --- |
| Web e aplicativo instalável pelo navegador | [manuelamariano.github.io/lume](https://manuelamariano.github.io/lume/) — testado automaticamente no Chromium; testes em celular real ainda pendentes ([TESTES.md](TESTES.md)). |
| Código-fonte | [Baixar ZIP](https://github.com/ManuelaMariano/lume/archive/refs/heads/main.zip) (versão publicada) · ou `git clone https://github.com/ManuelaMariano/lume.git` · ou o botão verde **Code → Download ZIP** no GitHub |
| No celular | Abra o site e use *Adicionar à tela inicial*. Não há aplicativo de loja nem APK. |

## Funcionalidades

- **Salvamento com conferência**: a foto é copiada para dentro do app na hora da escolha, a memória é gravada numa única transação e relida antes do aviso “Sua memória foi guardada! ✦”.
- **Rascunho automático**: o que está no editor é guardado a cada mudança e volta depois de fechar ou recarregar a página. Se a gravação falhar, nada é apagado e aparecem *Tentar novamente*, *Salvar imagem no dispositivo* e *Recuperar rascunho*.
- **Meu álbum**: páginas por mês, contagem, lista ou grade, busca por título ou lugar, filtros por ano, categoria e favoritos, ordem, seleção múltipla e tela ampliada.
- **Salvar na galeria**: JPEG 2700 × 900 pronto em um toque. No iPhone e no iPad, abre o menu do sistema, que tem *Salvar Imagem*; no Android e no computador, baixa o arquivo. **Mais formatos** traz PNG, Stories, quadrado e PDF, só a frente ou frente e verso.

- **Editor em 4 etapas** — Foto, Informações, Estilo e Revisão. Várias fotos por memória, escolha de capa, recorte com arrasto/zoom/rotação, orientação EXIF correta, sugestão da data de captura, validação em português.
- **Ingresso 3:1** — foto à esquerda com estrela cromada, título, cidade, data em matriz de pontos, picote, recortes semicirculares e canhoto com código de barras decorativo e número da memória.
- **Verso** com história, data completa, local, pessoas, música, fotos extras e **QR Code gerado localmente** (aponta só para o link escolhido). Virada em **CSS 3D**.
- **18 paletas** (6 temas do lume. e 12 paletas Y2K), com ajuste de fundo, canhoto, borda, texto e detalhes e conta-gotas da própria foto.
- **10 texturas** de papel (holográfico, glitter, cromado, perolado, gel, jeans, xadrez, estrelado, corações, zebra), com intensidade e área de aplicação.
- **Cartela com 25 enfeites Y2K** em vetor: arrastar, tamanho, rotação, espelhar, duplicar, posições prontas e desfazer.
- 3 fontes, 6 filtros, 3 bordas e adesivos clássicos.
- **Impressão** — Pequeno 9×3 cm, Médio 15×5 cm, Grande 18×6 cm ou personalizado; A4 retrato/paisagem; margens, espaçamento, cópias, linhas de corte; frente e verso com ajuste para a borda de virada; **prévia real da folha**, `window.print()` e **PDF em milímetros**; folha de teste com régua de 100 mm; alerta de resolução (alvo 300 ppp).
- **Compartilhar** pelo menu do sistema quando o navegador permite. As imagens geradas não carregam EXIF nem GPS.
- **Baixar fotos do álbum** — ZIP com um JPEG de cada ingresso, do álbum inteiro ou só dos selecionados.
- **Acervo** — grade 3 colunas no celular, busca, ano, mês, favoritas, álbuns, visualização ampliada com navegação e dados da câmera (sem GPS); abrir o ingresso pela foto ou criar outro a partir dela.
- **Perfil local** — foto, apelido, biografia, cor favorita, estatísticas reais, preferências de som/animação/flash, espaço usado, instalação, tutorial, privacidade.
- **Backup ZIP** com fotos originais + JSON versionado; restauração validada com resumo, **mesclar ou substituir**, numa única transação (falhou → nada muda).
- **Guardar uma cópia fora do aparelho** — no celular, o backup abre o menu de compartilhar do sistema (Google Drive, iCloud, WhatsApp, e-mail) quando o navegador permite; senão, baixa o arquivo. **Lembrete** discreto no Início a partir de 3 ingressos (sem backup, há mais de 30 dias ou 5+ mudanças), aviso no primeiro ingresso salvo e data do último backup no Perfil.
- **PWA** instalável e **offline** depois do primeiro carregamento.
- **Acessibilidade** — navegação por teclado, foco visível e restaurado, rótulos, mensagens de erro lidas por leitores de tela, `prefers-reduced-motion`.

## Tecnologias

HTML semântico, CSS (sem framework), JavaScript em módulos ES, Canvas API, File API, IndexedDB, Web App Manifest, Service Worker, Web Share API e CSS de impressão. **Sem etapa de build.**

Dependências empacotadas em `vendor/` (sem CDN): jsPDF 4.2.1, fflate 0.8.4, exifr 7.1.3 (lite), qrcode-generator 2.0.4 — todas MIT. Fontes Poppins e Doto (SIL OFL 1.1) em `assets/fonts/`. Detalhes em [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

## Estrutura

```
lume/
  index.html              página única
  manifest.webmanifest    PWA
  sw.js                   Service Worker (lista gerada por tools/gen-precache.mjs)
  css/                    main, components, animations, responsive, print
  js/
    app.js                inicialização, rotas, telas Início e Meu álbum, detalhe
    tickets.js            MODELO CENTRAL do ingresso (layout → SVG na tela e Canvas no PNG/PDF)
    editor.js             editor em 4 etapas
    photos.js             importação, EXIF, miniaturas, recorte e filtros
    database.js           IndexedDB, migrações, transações, rascunhos e conferência
    store.js              estado em memória
    print.js              folha A4, prévia, window.print, PDF
    export.js             Salvar na galeria, Mais formatos, compartilhamento
    album-export.js       ZIP com as imagens do álbum
    zip.js                escrita de ZIP sem carregar tudo na memória
    gallery.js            Acervo e álbuns
    profile.js            Perfil, preferências, tutorial
    backup.js             backup/restauração ZIP
    demo.js, ui.js, fx.js, art.js, icons.js, utils.js
  vendor/                 bibliotecas locais + licenses/
  assets/                 fonts, icons, demo
  tools/                  servidor local, gerador do cache, checagens, scripts de imagens
  tests/                  testes Playwright, fixtures
  docs/                   capturas e referências visuais
```

## Rodar no computador (VS Code)

O app precisa de um servidor HTTP: **abrir o `index.html` direto (file://) não habilita o Service Worker** e pode bloquear os módulos.

1. Instale o [Node.js](https://nodejs.org) 18 ou mais novo.
2. Abra a pasta `lume` no VS Code e, no terminal:
   ```bash
   npm start
   ```
3. Acesse **http://localhost:8080/lume/** (o servidor imita o subdiretório do GitHub Pages).

Por padrão, só o seu computador acessa esse servidor. Para testar no celular pela mesma rede Wi-Fi, use `HOST=0.0.0.0 npm start` (no PowerShell: `$env:HOST='0.0.0.0'; npm start`) e feche-o ao terminar.

Alternativas sem Node: `python3 -m http.server` numa pasta **acima** de `lume` e acesse `http://localhost:8000/lume/`, ou a extensão *Live Server* do VS Code.

### Testes

```bash
npm install                                    # instala playwright e pdfjs-dist (dev)
npx playwright install chromium                # navegador de teste (uma vez)
npm test                                       # 71 testes de aceitação, em processos paralelos
npm run check                                  # checagens rápidas sem navegador
```
Para usar um Chrome já instalado: `CHROME_PATH=/caminho/do/chrome npm test`. Resultados em `tests/output/` (ignorado pelo Git). Relatório em [TESTES.md](TESTES.md).

## Publicar no GitHub Pages

1. O código já está em `ManuelaMariano/lume`, branch `main`.
2. Em **Settings → Pages**, escolha *Deploy from a branch*, branch `main`, pasta `/ (root)` e salve (só precisa fazer uma vez).
3. O site ficará em `https://SEU-USUARIO.github.io/lume/`.

Todos os caminhos são relativos e o Service Worker usa escopo `./`, então funciona no subdiretório. **A cada nova versão**, aumente `VERSION` em `sw.js` e rode `npm run precache` antes do commit, para que as pessoas recebam a atualização.

## Como a pessoa guarda as memórias

1. **Guardar memória ♡** grava o ingresso no navegador do aparelho (sem conta). No primeiro ingresso, o app explica isso.
2. **Para ter uma cópia segura**, Perfil → *Fazer backup do Lume* (ou o lembrete no Início). No celular, escolha *Salvar no Drive, iCloud ou outro app*; no computador, *Baixar o arquivo* e guarde-o fora do aparelho.
3. **Para recuperar** em outro aparelho ou navegador: Perfil → *Restaurar backup* → escolha o ZIP → *Mesclar* ou *Substituir*.
4. **Para guardar só a imagem** de um ingresso: *Salvar na galeria*. Para todas de uma vez: *Baixar fotos do álbum*. As imagens não substituem o backup, porque não dá para editá-las de novo no app.

![Lembrete de backup](docs/screenshots/lembrete-backup.png)

## Privacidade

As memórias ficam no **IndexedDB deste navegador**. Não há conta, rastreadores, uploads automáticos ou serviços externos. Trocar de aparelho, usar navegação privada ou limpar os dados do site pode apagar tudo — **faça backups pelo Perfil**. Veja [PRIVACY.md](PRIVACY.md).

## Limitações conhecidas

- No PDF, o ingresso é uma imagem de 300 ppp (o texto não é vetorial); só a página complementar de textos longos é vetorial.
- HEIC só é aceito quando o próprio navegador sabe abrir o formato; nos outros, o app explica como converter. O Safari do iPhone normalmente entrega JPEG ao escolher a foto.
- O site não consegue saber se a imagem chegou à galeria: ele avisa que o download começou ou que o menu foi aberto.
- No Android, a imagem baixada vai para *Downloads*; a maioria das galerias mostra essa pasta, mas isso depende do aparelho.
- Fotos com mais de 4096 px no lado maior ou 10 MB são reduzidas ao entrar (JPEG de alta qualidade). O arquivo da sua galeria não muda.
- Navegação privada e limpeza dos dados do site apagam o álbum. O navegador também pode recusar o armazenamento persistente.
- O recorte é ajustável apenas para a foto de capa; fotos extras do verso usam enquadramento central.
- Testado automaticamente no Chromium e, em um roteiro avulso, no WebKitGTK (motor aparentado ao do Safari). Safari, Firefox, aparelhos reais e impressão física ainda precisam de teste manual (lista em [TESTES.md](TESTES.md)).

## Melhorias futuras

Veja [ROADMAP.md](ROADMAP.md). Para continuar o desenvolvimento, comece por [HANDOFF.md](HANDOFF.md).

## Créditos

Ilustrações (logo, estrela cromada, câmera), ícones, sons sintetizados e imagens de demonstração foram criados por código para este projeto, sem material de terceiros. Fontes e bibliotecas: [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

**Licença do código:** ainda não definida (`UNLICENSED` no `package.json`). Escolha uma — por exemplo MIT — antes de publicar, se quiser permitir reuso.
