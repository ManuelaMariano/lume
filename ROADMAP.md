# ROADMAP — lume.

Ordem de prioridade (a impressão continua sendo o foco do produto).

## Sincronização com Google Drive (em espera)
Em 2026-12-31 a autora pediu, para esta etapa, nada de login nem banco externo. Só retomar se ela pedir.

Objetivo: “Entrar com Google” e ter as memórias em vários aparelhos, ainda sem servidor próprio.
- Google Identity Services (modelo de token, só no navegador) + Drive API v3 na pasta oculta `appDataFolder` (escopo `drive.appdata` — o app só vê os próprios arquivos).
- Reaproveitar o formato do backup: um `manifest.json` + `photos/<id>.jpg` + `data/*.json`; enviar só o que mudou (`updatedAt`).
- Pré-requisitos da autora: projeto no Google Cloud, tela de consentimento OAuth, Client ID do tipo “Aplicativo da Web” com origem `https://manuelamariano.github.io`. Até a verificação do Google, há aviso de “app não verificado” e limite de usuários de teste.
- O Client ID é público (pode ir no código); não há segredo no navegador.
- Mantém o backup ZIP como alternativa para quem não quer conta.

## v0.2.x — Validação no mundo real
1. Testar impressão física (P, M, G; frente e verso nas duas viradas) e ajustar margens/instruções conforme resultados.
2. Testar em iPhone (Safari), Android (Chrome) e Firefox/Safari no computador; corrigir diferenças.
3. Testar com leitor de tela (VoiceOver, TalkBack, NVDA).
4. Medir desempenho com 300+ fotos (miniaturas virtualizadas se necessário).

## v0.4 — Impressão melhor
5. Texto vetorial no PDF (registrar Poppins/Doto TTF no jsPDF e desenhar a partir de `layoutTicket`).
6. Opção de centralizar a grade verticalmente e de marcas de corte também no verso.
7. Ajuste fino de deslocamento do verso (± mm) para impressoras desalinhadas.
8. Papéis Carta e A5.

## v0.5 — Editor
9. Recorte das fotos extras do verso; reordenar fotos.
10. Adesivos arrastáveis e mais adesivos próprios.
12. Recorte da foto do perfil.

## v0.6 — Coleção
13. Filtro por pessoa.
14. Linha do tempo anual e “neste dia”.
15. Exportar a coleção inteira como PDF de álbum.

## Ideias
- HEIC por decodificador local: `libheif` avaliado e não adotado (LGPL, cerca de 1,4 MB, exigiria afrouxar a CSP).
- Tema escuro da interface.
- GitHub como sincronização avançada (token pessoal colado nas configurações) — avaliado e não priorizado: exige conta e token técnico, inadequado para o público geral.
- Compartilhar ingresso como link (exigiria hospedagem — fora do escopo atual “sem servidor”).
