# ROADMAP — lume.

Ordem de prioridade (a impressão continua sendo o foco do produto).

## v0.2 — Validação no mundo real
1. Testar impressão física (P, M, G; frente e verso nas duas viradas) e ajustar margens/instruções conforme resultados.
2. Testar em iPhone (Safari), Android (Chrome) e Firefox/Safari no computador; corrigir diferenças.
3. Testar com leitor de tela (VoiceOver, TalkBack, NVDA).
4. Medir desempenho com 300+ fotos (miniaturas virtualizadas se necessário).

## v0.3 — Impressão melhor
5. Texto vetorial no PDF (registrar Poppins/Doto TTF no jsPDF e desenhar a partir de `layoutTicket`).
6. Opção de centralizar a grade verticalmente e de marcas de corte também no verso.
7. Ajuste fino de deslocamento do verso (± mm) para impressoras desalinhadas.
8. Papéis Carta e A5.

## v0.4 — Editor
9. Recorte das fotos extras do verso; reordenar fotos.
10. Adesivos arrastáveis e mais adesivos próprios.
11. Rascunho persistente no IndexedDB (sobrevive a recarregar).
12. Recorte da foto do perfil.

## v0.5 — Coleção
13. Ordenação alternativa (criação, título), filtro por cidade/pessoa.
14. Linha do tempo anual e “neste dia”.
15. Exportar a coleção inteira como PDF de álbum.

## Ideias
- Suporte a HEIC via decodificador local (avaliar licença e tamanho).
- Tema escuro da interface.
- Compartilhar ingresso como link (exigiria hospedagem — fora do escopo atual “sem servidor”).
