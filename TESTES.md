# TESTES — lume. v0.4.0

## Álbum de memórias (2026-12-31, branch `album-de-memorias`)

### 1. Automatizados (Chromium sem interface, Playwright 1.63.0, Linux)
`npm run check` sem falhas; `npm test`: **71 de 71** (45 anteriores + 26 novos em `tests/album.mjs`), 0 erros de console.

| Grupo | O que cobre | Resultado |
|---|---|---|
| salvar | foto que some ou muda antes de guardar; conexão encerrada; fechar e reabrir o navegador; toque duplo sem duplicar; armazenamento indisponível desde o início | ✔ 5 de 5 |
| rascunho | recarregar no meio da edição; rascunho de edição e descarte; falta de espaço simulada e real (cota do Chromium); navegador que recusa Blobs; gravação não confirmada na releitura | ✔ 6 de 6 |
| fotos | redução de foto 9000 × 6000; HEIC sem suporte; original ilegível; imagem exportada comparada com a tela | ✔ 4 de 4 |
| galeria | download no Android; menu do sistema e cancelamento no iPhone; iPhone sem compartilhamento; formatos e dimensões; janela depois de guardar | ✔ 5 de 5 |
| album | contagem, meses, busca, filtros, grade; ampliar e excluir; ZIP de imagens; backup e mesclar sem duplicar; banco da versão anterior; telas de 320 a 1440 px | ✔ 6 de 6 |

A falha de salvamento foi reproduzida na v0.3.1 (arquivo movido e conexão encerrada) antes da correção.

Na última execução completa, 70 de 71 passaram; a falha era do próprio teste “original ilegível” (corrida com a releitura do banco). Corrigido o teste, ele passou 10 vezes seguidas. O código do app não mudou por isso.

### 2. Emulação
- **Jornada por toque em 4 celulares emulados** (`tests/celular.mjs`): Pixel 7, Galaxy S9+, iPhone 13 (com áreas seguras) e iPhone SE, processador 4x mais lento. 47 de 47 etapas: tutorial, criar, guardar, Salvar na galeria, compartilhar e cancelar, fechar e reabrir, recuperar rascunho, editar, celular deitado, e servidor desligado (abrir, criar, guardar, baixar). Rodar: `node tests/celular.mjs`.
- **Instalação do PWA no Chrome de computador**: instalado, servidor desligado, aberto pelo atalho em janela própria ✔. No celular só foram conferidos os critérios de instalação.
- O simulador revelou, e foi corrigido: Início vazio mais largo que a tela em 320 px, o que tirava o “Pular” do tutorial do alcance do toque; “Rascunho guardado” visível antes de a última digitação ser gravada; botões de lista e grade com 38 px de altura (agora 44).
- O emulador completo do Android não foi usado: o contêiner não tem aceleração de virtualização e a rede bloqueia o download. O simulador de iPhone só existe no macOS.
- Android e iPhone nos testes acima são **perfis emulados no Chromium** (tamanho, toque e identificação do navegador), com um menu de compartilhar falso. Provam as escolhas do código, não o comportamento do sistema.
- Roteiro avulso no **WebKitGTK 2.52.6** (motor aparentado ao do Safari, em Linux): criar, recuperar rascunho, guardar, exportar, backup, mesclar e ZIP do álbum ✔. Esse motor não tem `navigator.share` nem `storage.persist`.
- Atualização 0.3.1 → 0.4.0 pelo aviso “Atualizar” e volta à 0.3.1, no Chromium: memória, foto (por hash), perfil e sequência idênticos ✔.

### 3. Aparelhos reais: nenhum teste feito
Pendente no Android (Chrome, Samsung Internet) e no iPhone (Safari, app na tela inicial):
1. Criar uma memória com foto da galeria e outra pela câmera; tocar em Guardar memória.
2. Fechar o navegador por completo, reabrir e conferir o álbum.
3. Começar outra memória, fechar no meio e reabrir: o rascunho deve estar no Início.
4. Salvar na galeria e procurar a imagem na Galeria (Android, pasta Downloads) ou em Fotos (iPhone, *Salvar Imagem*).
5. Compartilhar no WhatsApp e no Instagram.
6. Fazer backup do Lume, guardar o ZIP e restaurar com Mesclar.
7. Instalar na tela inicial e abrir em modo avião.

Também sem teste: Firefox, Safari de verdade, leitores de tela, impressão em papel e álbuns com centenas de fotos.

---
# Registro da v0.3.1

## Segurança (2026-12-30, branch `correcoes-seguranca`)
Mesmo ambiente da seção abaixo. `npm run check` sem falhas; `npm test`: **45 de 45** (40 anteriores + 5 novos em `tests/seguranca.mjs`). Os 5 novos falham na v0.3.0.

| Verificação | Resultado |
|---|---|
| ZIP malformado é recusado sem travar | ✔ |
| Mesclar mantém foto e categoria existentes e traz as novas | ✔ |
| Endereço inexistente e outro arquivo não substituem a cópia offline | ✔ |
| Aviso de localização no diálogo de backup | ✔ |
| Servidor local: só 127.0.0.1, `.git` recusado, endereço inválido responde 400 | ✔ |

## Etapa Estilo Y2K (2026-12-30, branch `estilo-y2k`)
Ambiente: Linux (contêiner), Node.js 22, Playwright 1.63.0, Chromium sem interface. `npm run check` sem falhas; `npm test`: **40 de 40** (25 anteriores + 15 novos em `tests/estilo.mjs`), 0 erros de console.

| Verificação | Resultado |
|---|---|
| Ingresso antigo abre e é salvo sem textura, enfeite ou cor nova | ✔ |
| Comparação avulsa `main` × branch: 6 temas × 3 estilos × frente e verso | ✔ 36 de 36 iguais em pixels e em SVG |
| Fluxo em 360 px: paleta, cor própria, textura, dois laços iguais, brilhos perto da data, controles | ✔ |
| Reabrir, editar e restaurar backup em outro perfil | ✔ pixels idênticos |
| Backup com campos inválidos; formato 1 | ✔ descartados; ✔ lido |
| Desfazer, Remover enfeites, Voltar às cores, Liso | ✔ mexem só no que dizem |
| Conta-gotas sem rede | ✔ 0 requisições |
| Proteção de textos, códigos, picote e corte | ✔ 480 posições sorteadas, 0 invasões |
| Contraste do texto em 18 paletas × 11 acabamentos, a 9 × 3 cm / 300 ppp | ✔ pior caso 4,6 (inicial) e 3,9 (máxima) |
| SVG × Canvas nas 10 texturas; coleção = detalhe | ✔ diferença média ≤ 0,02 em 255 |
| PNG, JPEG, Stories, Post, PDF, A4 frente e verso | ✔ gerados e olhados |
| QR do verso em JPEG, 9 × 3 cm / 300 ppp (leitor jsQR, avulso) | ✔ 40 de 40 lidos |
| 360, 390 e 1280 px: sem rolagem lateral, toque, ampliar | ✔ |
| Teclado, offline, favorito sem a estrela | ✔ |

**Ainda exige aparelho ou papel:** arrastar com o dedo em iPhone (Safari) e Android; seletor de cor nativo do iPhone; fluidez com muitos ingressos com glitter; impressão em 9 × 3 cm em papel comum e fotográfico (glitter, jeans, data pontilhada); QR impresso lido pela câmera; corte real.

---
# Registro da v0.2.0

## Ambiente da última execução
- Data: 2026-12-29
- Sistema: Linux (contêiner), Node.js 22.24, Playwright 1.63.0
- Navegador: Google Chrome 159.0.8154.112 (Chromium), sem interface gráfica, fuso America/Sao_Paulo, locale pt-BR
- Servidor: `tools/serve.mjs` publicando o projeto em `/lume/` (simula o GitHub Pages)
- Comando: `CHROME_PATH=/usr/bin/google-chrome npm test` (+ `npm run check`)

## Resultado: 25 de 25 testes automatizados passaram — 0 erros de console (duas execuções seguidas)

| # | Teste | Resultado | Evidência |
|---|---|---|---|
| 1 | Primeira visita mostra “Toda coleção começa com uma lembrança.” e tutorial pulável | ✔ | |
| 2 | Validação em português (título, data, URL `javascript:` recusada, `aria-invalid`) | ✔ | |
| 3 | JPEG corrompido e TXT recusados com mensagem; nada entra na memória | ✔ | |
| 4 | EXIF Orientation=6 aplicada uma única vez (seta para cima no recorte) e data 14.09.2026 21:30 sugerida | ✔ | pixels amostrados no canvas |
| 5 | Criar memória com foto, data, cidade e história; recarregar e confirmar persistência | ✔ | foto gravada 800×1200 (orientada) |
| 6 | Virar com CSS 3D (`perspective`, `preserve-3d`, `backface-visibility: hidden`) | ✔ | |
| 7 | Botão Voltar do navegador fecha o detalhe | ✔ | |
| 8 | Favoritar pela estrela sem abrir detalhes; foco volta ao card após fechar o modal | ✔ | |
| 9 | Foto de baixa resolução (320×200) gera alerta no editor e na impressão; título limitado a 80 caracteres com aviso de abreviação | ✔ | ~109 ppp no Médio |
| 10 | Busca por título, filtro por ano e favoritos; ordem do mais recente ao mais antigo | ✔ | |
| 11 | Duplicar compartilha fotos; excluir o original mantém a foto usada pela cópia | ✔ | contagem no IndexedDB |
| 12 | Editar ingresso (cidade e tema) preserva os demais dados | ✔ | |
| 13 | PNG 2700×900, JPEG 2700×900, Stories 1080×1920, Post 1080×1080, PNG com verso 2700×1860; JPEG sem EXIF | ✔ | |
| 14 | Distribuição na A4: P 2×8=16 (retrato) / 2×5=10 (paisagem); M 1×5 / 1×3; G 1×4 / 1×3; tamanho que não cabe gera erro; nenhum ingresso cortado | ✔ | |
| 15 | PDF: página A4 (210×297 mm) e ingressos com 90×30, 150×50 e 180×60 mm exatos; frente e verso em páginas intercaladas + página complementar | ✔ | medido com pdf.js |
| 16 | Diálogo de impressão: prévia com 2 páginas; `window.print()` chamado; folhas de 210 mm e itens de 90 mm; `@page A4 portrait`; `@media print` oculta menus | ✔ | |
| 17 | Acervo: criar álbum, adicionar foto, ver EXIF (câmera, ISO, f/, 1/125 s) sem GPS, abrir o ingresso pela foto | ✔ | |
| 18 | Backup ZIP → restaurar num perfil limpo (2 ingressos, 2 fotos, 1 álbum, imagens visíveis); ZIP inválido recusado sem alterar dados | ✔ | |
| 19 | Demonstração separada (não conta nas estatísticas); barra inferior não cobre o último ingresso | ✔ | |
| 20 | Sem rolagem horizontal em 320, 390, 768 e 1440 px nas 4 telas | ✔ | capturas em tests/output |
| 21 | Acessibilidade básica: botões/links com nome, imagens com `alt`, foco visível | ✔ | |
| 22 | Offline: com o SW ativo, recarregar sem rede abre o app | ✔ | cache `lume-app-0.1.0` |
| 23 | Manifesto com escopo `./`, `standalone`, ícones e ícone *maskable* acessíveis | ✔ | |
| 24 | Aviso de dados locais só no 1º ingresso; lembrete de backup aparece com 3 ingressos, some após o backup; nome `lume-backup-AAAA-MM-DD.zip`; “Último backup: hoje” no Perfil | ✔ | `docs/screenshots/lembrete-backup.png` |
| 25 | Conteúdo malicioso em título/cidade/história não executa (XSS) | ✔ | |

Checagens estáticas (`npm run check`): sintaxe de todos os módulos, todos os arquivos do cache existem, nenhum CDN.

## Diferença entre teste digital e impressão física
Os testes 14–16 verificam **digitalmente** que o PDF e a folha HTML têm as medidas certas em milímetros. **Nenhuma impressão em papel foi feita.** Margens físicas, escala do driver e alinhamento do verso dependem da impressora.

## Não testado (pendências reais)
- Impressão física (P, M, G; frente e verso nas duas viradas; folha de teste com régua de 100 mm).
- Safari (macOS/iOS) e Firefox — apenas Chromium foi automatizado.
- Aparelhos reais Android e iPhone, câmera via `capture`, áreas seguras (notch), teclado virtual.
- Web Share API com arquivos — o Chromium sem interface não oferece, então só o caminho “Baixar o arquivo” foi testado. **Atenção:** o Chrome no Android pode recusar compartilhar `.zip`; nesse caso o app mostra só “Baixar o arquivo” (o código verifica com `navigator.canShare`). No iPhone (Safari) o compartilhamento de ZIP costuma funcionar — confirmar em aparelho real.
- Instalação do PWA (`beforeinstallprompt`) e atualização de versão com o aviso “Atualizar”.
- Falta de espaço de armazenamento (`QuotaExceededError`) — tratada no código, não provocada em teste.
- Leitores de tela (VoiceOver, TalkBack, NVDA).
- Desempenho com centenas de fotos grandes.
- Publicação real no GitHub Pages (simulada com o servidor local em `/lume/`).

## Como reproduzir uma falha
1. `ONLY="parte do nome do teste" npm test` roda só os testes correspondentes.
2. Em falha, a captura vai para `tests/output/falha-N.png` e o detalhe para `tests/output/results.json`.
3. `DEBUG=1` mostra as mensagens do console do navegador.

## Roteiro manual sugerido (impressão física)
1. Perfil → Ver demonstração. Abra “Noite de show” → Imprimir → Pequeno, Frente e verso, Pela lateral → **Folha de teste (PDF)**.
2. Imprima em escala 100%, margens “Nenhuma”. Meça a régua (100 mm). Contra a luz, o círculo do verso deve coincidir com o alvo.
3. Se não coincidir, troque para “Por cima” e repita.
4. Imprima o PDF real e confira 9×3 cm com régua; repita para Médio e Grande.
